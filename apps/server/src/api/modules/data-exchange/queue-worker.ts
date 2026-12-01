/**
 * Worker adapters for the Phase 15 drivers (free-plan.md). The binding objects of Cloudflare (queue
 * messages, queue producers, cron events) are described by the small interfaces below, so this file is
 * tested with fakes. The real wiring is in worker-wiring.ts. Nothing here creates a Cloudflare resource.
 */
import {
  runDailyRetention,
  runQueueSweep,
  handleAdvanceMessage,
  type AdvanceMessage,
  type AdvanceOutcome,
  type CronDeps,
  type DriverKind,
  type QueueDeps,
} from "./queue-driver.js"

/** One delivered queue message (the part of Cloudflare's Message this code uses). */
export interface QueueMessageLike {
  body: unknown
  /** Delivery attempt number, 1 on the first try. */
  attempts: number
  ack(): void
  retry(options?: { delaySeconds?: number }): void
}

/** A queue producer binding. */
export interface QueueSender {
  send(body: unknown, options?: { delaySeconds?: number }): Promise<unknown>
}

export interface QueueWorkerDeps extends QueueDeps {
  /** Where the next step of a job goes. */
  queue: QueueSender
  /** Dead letter queue. Absent: a dead message is logged and dropped. */
  dlq?: QueueSender
  log?(event: string, data: Record<string, unknown>): void
}

/**
 * Handles the messages of one queue delivery. The queue is configured with max_batch_size 1, so each
 * invocation runs one small advance (free plan: 10 ms CPU, 50 subrequests). Every message is acknowledged
 * or retried on its own. A failed hand-over (the next step or the dead letter send) retries the message
 * instead of losing the job, because the database row stays the source of truth and an advance is safe to repeat.
 */
export async function handleQueueBatch(messages: readonly QueueMessageLike[], deps: QueueWorkerDeps): Promise<void> {
  const log = deps.log ?? (() => {})
  for (const m of messages) {
    const decision = await handleAdvanceMessage(m.body, m.attempts, deps)
    try {
      if (decision.action === "ack") {
        if (decision.next) await deps.queue.send(decision.next)
        m.ack()
      } else if (decision.action === "retry") {
        m.retry({ delaySeconds: decision.delaySeconds })
      } else {
        log("data-exchange.queue.dead", { reason: decision.reason, attempts: m.attempts })
        if (deps.dlq) await deps.dlq.send({ reason: decision.reason, body: m.body })
        m.ack()
      }
    } catch (error) {
      log("data-exchange.queue.handover-failed", { action: decision.action, error: error instanceof Error ? error.message : "unknown" })
      m.retry({ delaySeconds: 30 })
    }
  }
}

/** Cron expressions in wrangler.jsonc. Two of the five free-plan triggers. */
export const SWEEP_CRON = "*/15 * * * *"
export const RETENTION_CRON = "17 3 * * *"

/**
 * Most jobs one sweep restarts: the usable daily queue messages (free-plan.md section 2, about 2,333)
 * spread over the 96 sweeps of a day. The per-day counter (queue-usage.ts) is the day budget; this cap only keeps one sweep inside the subrequest limit.
 */
export const SWEEP_ENQUEUE_CAP = 24

export interface ScheduledDeps extends CronDeps {
  log?(event: string, data: Record<string, unknown>): void
}

/** Runs the job that belongs to the cron expression that fired. Unknown expressions do nothing. */
export async function handleScheduled(cron: string, now: Date, deps: ScheduledDeps): Promise<unknown> {
  if (cron === SWEEP_CRON) return runQueueSweep(now, deps)
  if (cron === RETENTION_CRON) return runDailyRetention(now, deps)
  deps.log?.("data-exchange.cron.unknown", { cron })
  return null
}

type ServiceResult = { success: true; data: unknown } | { success: false; error: string; msg?: string }

/** Job states that mean "nothing left to advance here": another driver finished or cancelled the job. */
const NOTHING_TO_DO = new Set(["IMPORT_INVALID_STATE", "EXPORT_INVALID_STATE"])
/** Errors a retry cannot fix. */
const PERMANENT = new Set([
  "DATA_EXCHANGE_JOB_NOT_FOUND",
  "DATA_EXCHANGE_FORBIDDEN",
  "IMPORT_ENTITY_UNSUPPORTED",
  "EXPORT_ENTITY_UNSUPPORTED",
])

/** Maps the result of the import or export advance service to what the queue driver needs. */
export function toAdvanceOutcome(kind: DriverKind, result: ServiceResult): AdvanceOutcome {
  if (!result.success) {
    if (NOTHING_TO_DO.has(result.error)) return "done"
    return PERMANENT.has(result.error) ? "permanent-failure" : "transient-failure"
  }
  const data = (result.data ?? {}) as { remaining?: number; done?: boolean }
  if (kind === "import") return typeof data.remaining === "number" && data.remaining > 0 ? "more" : "done"
  return data.done === true ? "done" : "more"
}

export type { AdvanceMessage }
