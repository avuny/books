import { and, eq, isNull, lte, or } from "@avuny/db"
import { scheduledJobRuns, scheduledJobs, type DB } from "@avuny/db"
import type { z } from "@avuny/zod"
import { nextCronRun, validateCron } from "../../../lib/cron.js"

/**
 * Job dispatcher (A6-01, PLATFORM-ADMIN-SPEC 7.1, PAC9). Handlers are code; the database holds the
 * schedule, parameters and history. One cron tick calls `runDueJobs`. A job is claimed by moving
 * `next_run_at` forward in a single conditional update, so overlapping ticks and a concurrent
 * "run now" cannot start the same scheduled run twice. Handlers must be idempotent.
 */

export interface JobContext {
  db: DB
  now: Date
  params: Record<string, unknown>
  triggeredBy: "cron" | "admin"
}

export interface JobDefinition {
  key: string
  description: string
  /** Cron expression, UTC, at least 5 minutes between runs. */
  defaultSchedule: string
  /** Validates admin-editable parameters. */
  paramsSchema: z.ZodType<Record<string, unknown>>
  defaultParams: Record<string, unknown>
  /** Returns how many items it processed. */
  run: (ctx: JobContext) => Promise<number>
}

export type JobRegistry = ReadonlyMap<string, JobDefinition>

export const createJobRegistry = (jobs: JobDefinition[]): JobRegistry => {
  const map = new Map<string, JobDefinition>()
  for (const j of jobs) {
    if (map.has(j.key)) throw new Error(`Duplicate job key ${j.key}`)
    if (!validateCron(j.defaultSchedule))
      throw new Error(`Bad default schedule for ${j.key}`)
    map.set(j.key, j)
  }
  return map
}

/** Create rows for handlers that have none yet. Existing rows (admin edits) are never overwritten. */
export async function syncJobs(
  db: DB,
  registry: JobRegistry,
  now: Date = new Date()
): Promise<void> {
  for (const job of registry.values()) {
    await db
      .insert(scheduledJobs)
      .values({
        key: job.key,
        enabled: true,
        schedule: job.defaultSchedule,
        params: job.defaultParams,
        nextRunAt: nextCronRun(job.defaultSchedule, now),
      })
      .onConflictDoNothing()
  }
}

export interface RunOutcome {
  key: string
  status: "succeeded" | "failed"
  processed: number
  error?: string
}

async function execute(
  db: DB,
  job: JobDefinition,
  params: Record<string, unknown>,
  now: Date,
  triggeredBy: "cron" | "admin",
  adminId: string | null
): Promise<RunOutcome> {
  const [run] = await db
    .insert(scheduledJobRuns)
    .values({ jobKey: job.key, startedAt: now, triggeredBy, adminId })
    .returning({ id: scheduledJobRuns.id })
  const parsed = job.paramsSchema.safeParse(params)
  let outcome: RunOutcome
  if (!parsed.success) {
    outcome = {
      key: job.key,
      status: "failed",
      processed: 0,
      error: "Invalid parameters",
    }
  } else {
    try {
      const processed = await job.run({
        db,
        now,
        params: parsed.data,
        triggeredBy,
      })
      outcome = { key: job.key, status: "succeeded", processed }
    } catch (e) {
      outcome = {
        key: job.key,
        status: "failed",
        processed: 0,
        error: e instanceof Error ? e.message : String(e),
      }
    }
  }
  await db
    .update(scheduledJobRuns)
    .set({
      finishedAt: new Date(),
      status: outcome.status,
      processedCount: outcome.processed,
      error: outcome.error?.slice(0, 1000) ?? null,
    })
    .where(eq(scheduledJobRuns.id, run!.id))
  await db
    .update(scheduledJobs)
    .set({ lastRunAt: now })
    .where(eq(scheduledJobs.key, job.key))
  return outcome
}

/** One tick: run every enabled, due job whose handler exists. Returns what ran. */
export async function runDueJobs(
  db: DB,
  registry: JobRegistry,
  now: Date = new Date()
): Promise<RunOutcome[]> {
  await syncJobs(db, registry, now)
  const due = await db
    .select()
    .from(scheduledJobs)
    .where(
      and(
        eq(scheduledJobs.enabled, true),
        or(isNull(scheduledJobs.nextRunAt), lte(scheduledJobs.nextRunAt, now))
      )
    )
  const out: RunOutcome[] = []
  for (const row of due) {
    const job = registry.get(row.key)
    if (!job) continue
    const next = nextCronRun(row.schedule, now)
    // Claim: only the tick that moves next_run_at wins. A second tick sees zero rows updated.
    const claimed = await db
      .update(scheduledJobs)
      .set({ nextRunAt: next })
      .where(
        and(
          eq(scheduledJobs.key, row.key),
          row.nextRunAt
            ? eq(scheduledJobs.nextRunAt, row.nextRunAt)
            : isNull(scheduledJobs.nextRunAt)
        )
      )
      .returning({ key: scheduledJobs.key })
    if (claimed.length === 0) continue
    out.push(await execute(db, job, row.params, now, "cron", null))
  }
  return out
}

export type RunNowResult = RunOutcome | { key: string; status: "unknown_job" }

/** Admin "run now": runs once with the stored parameters and does not move the schedule. */
export async function runJobNow(
  db: DB,
  registry: JobRegistry,
  key: string,
  adminId: string | null,
  now: Date = new Date()
): Promise<RunNowResult> {
  const job = registry.get(key)
  if (!job) return { key, status: "unknown_job" }
  await syncJobs(db, registry, now)
  const [row] = await db
    .select()
    .from(scheduledJobs)
    .where(eq(scheduledJobs.key, key))
  return execute(
    db,
    job,
    row?.params ?? job.defaultParams,
    now,
    "admin",
    adminId
  )
}
