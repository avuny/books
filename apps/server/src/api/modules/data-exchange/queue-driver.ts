/**
 * Phase 15 drivers (architecture.md, driver 3): a queue consumer and a cron sweep call the same
 * advance functions the client loop uses. Everything here is pure logic with injected effects, so
 * it is tested without any Cloudflare resource. Binding code (the `queue` and `scheduled` exports of
 * the Worker) is a thin adapter that is added only after the owner has created the queue and cron.
 */

export type DriverKind = "import" | "export"

export interface AdvanceMessage {
  kind: DriverKind
  orgId: string
  jobId: string
  /** The job creator. The advance call runs with this user's permissions, never with elevated ones. */
  actorId: string
  /** Advances done so far for this job through the queue. */
  steps: number
}

export const QUEUE_LIMITS = {
  /** Hard stop for a job driven by the queue: a loop that never finishes is reported, not repeated. */
  maxSteps: 1_000,
  /** Delivery attempts for one message before it goes to the dead letter queue. */
  maxAttempts: 5,
  backoffBaseSeconds: 10,
  backoffMaxSeconds: 600,
} as const

const ID = /^[A-Za-z0-9-]{8,64}$/

/** Queue bodies are untrusted until parsed. Returns null for anything that is not a well formed message. */
export function parseAdvanceMessage(body: unknown): AdvanceMessage | null {
  if (typeof body !== "object" || body === null) return null
  const b = body as Record<string, unknown>
  if (b.kind !== "import" && b.kind !== "export") return null
  for (const k of ["orgId", "jobId", "actorId"] as const) if (typeof b[k] !== "string" || !ID.test(b[k] as string)) return null
  if (typeof b.steps !== "number" || !Number.isInteger(b.steps) || b.steps < 0) return null
  return { kind: b.kind, orgId: b.orgId as string, jobId: b.jobId as string, actorId: b.actorId as string, steps: b.steps }
}

/** What one advance call reported. `more` means the job has work left. */
export type AdvanceOutcome = "more" | "done" | "transient-failure" | "permanent-failure"

export type QueueDecision =
  | { action: "ack"; next?: AdvanceMessage }
  | { action: "retry"; delaySeconds: number }
  | { action: "dead"; reason: string }

export const backoffSeconds = (attempt: number): number =>
  Math.min(QUEUE_LIMITS.backoffMaxSeconds, QUEUE_LIMITS.backoffBaseSeconds * 2 ** Math.max(0, attempt - 1))

export interface QueueDeps {
  advance(msg: AdvanceMessage): Promise<AdvanceOutcome>
}

/**
 * One delivery. `attempt` is the delivery attempt number of this message (1 on the first try).
 * Finished work is acknowledged. Work with more to do acknowledges and asks for the next message,
 * so one failing step is retried on its own instead of replaying earlier steps.
 */
export async function handleAdvanceMessage(body: unknown, attempt: number, deps: QueueDeps): Promise<QueueDecision> {
  const msg = parseAdvanceMessage(body)
  if (!msg) return { action: "dead", reason: "malformed message" }
  if (msg.steps >= QUEUE_LIMITS.maxSteps) return { action: "dead", reason: "step limit reached" }
  let outcome: AdvanceOutcome
  try {
    outcome = await deps.advance(msg)
  } catch {
    outcome = "transient-failure"
  }
  switch (outcome) {
    case "done":
      return { action: "ack" }
    case "more":
      return { action: "ack", next: { ...msg, steps: msg.steps + 1 } }
    case "permanent-failure":
      return { action: "dead", reason: "permanent failure" }
    case "transient-failure":
      return attempt >= QUEUE_LIMITS.maxAttempts ? { action: "dead", reason: "attempts exhausted" } : { action: "retry", delaySeconds: backoffSeconds(attempt) }
  }
}

export interface StalledJob {
  kind: DriverKind
  orgId: string
  jobId: string
  actorId: string
  /** Last time an advance ran. Null when none ran yet. */
  lastAdvanceAt: Date | null
}

export interface CronDeps {
  /** Messages the queue may still carry today (free plan: see free-plan-budget.ts). Omit for no cap. */
  messagesLeftToday?(): Promise<number>
  /** Jobs in a running state, with their last advance time. */
  listRunningJobs(): Promise<StalledJob[]>
  enqueue(msg: AdvanceMessage): Promise<void>
  runImportRetention(now: Date): Promise<{ expired: number; rowsDeleted: number }>
  runExportRetention(now: Date): Promise<{ chunksDeleted: number }>
  /** Deletes stored export files of jobs the retention above expired. Optional (no R2 store yet). */
  deleteStoredFiles?(now: Date): Promise<number>
  /** Attachment retention (30 day purge of deleted files and of closed organizations' files). Optional. */
  runAttachmentRetention?(now: Date): Promise<{ deletedFiles: number; closedOrgFiles: number }>
}

export const SWEEP_STALL_SECONDS = 120

/** Jobs that no client is driving: running, and no advance for a while. */
export function pickStalled(jobs: readonly StalledJob[], now: Date, stallSeconds = SWEEP_STALL_SECONDS): StalledJob[] {
  return jobs.filter((j) => j.lastAdvanceAt === null || now.getTime() - j.lastAdvanceAt.getTime() >= stallSeconds * 1000)
}

/** Queue sweep (every 15 minutes): restarts stalled jobs. A job that is still being advanced is left alone. */
export async function runQueueSweep(now: Date, deps: CronDeps): Promise<{ enqueued: number; deferred: number }> {
  const all = pickStalled(await deps.listRunningJobs(), now)
  // Oldest first, so a job that has waited longest is restarted first when the day's budget is short.
  const byAge = [...all].sort((a, b) => (a.lastAdvanceAt?.getTime() ?? 0) - (b.lastAdvanceAt?.getTime() ?? 0))
  const left = deps.messagesLeftToday ? await deps.messagesLeftToday() : Infinity
  const stalled = byAge.slice(0, Math.max(0, left))
  for (const j of stalled) await deps.enqueue({ kind: j.kind, orgId: j.orgId, jobId: j.jobId, actorId: j.actorId, steps: 0 })
  return { enqueued: stalled.length, deferred: all.length - stalled.length }
}

/** Daily cleanup: expiry and deletion of import rows and export files. One failing part does not stop the others. */
export async function runDailyRetention(now: Date, deps: CronDeps) {
  const part = async <T>(fn: () => Promise<T>): Promise<{ ok: true; value: T } | { ok: false }> => {
    try {
      return { ok: true, value: await fn() }
    } catch {
      return { ok: false }
    }
  }
  const imports = await part(() => deps.runImportRetention(now))
  const exports_ = await part(() => deps.runExportRetention(now))
  const files = deps.deleteStoredFiles ? await part(() => deps.deleteStoredFiles!(now)) : null
  const attachmentFiles = deps.runAttachmentRetention ? await part(() => deps.runAttachmentRetention!(now)) : null
  return {
    imports: imports.ok ? imports.value : null,
    exports: exports_.ok ? exports_.value : null,
    storedFilesDeleted: files && files.ok ? files.value : null,
    attachments: attachmentFiles && attachmentFiles.ok ? attachmentFiles.value : null,
    failed: [
      !imports.ok && "imports",
      !exports_.ok && "exports",
      files && !files.ok && "storedFiles",
      attachmentFiles && !attachmentFiles.ok && "attachments",
    ].filter(Boolean) as string[],
  }
}
