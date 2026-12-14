/**
 * Cloudflare Workers Free plan budget for the Phase 15 drivers (docs/modules/import-export/free-plan.md).
 * Pure logic. The limits are Cloudflare's published numbers, read 2026-12-01:
 *  - Workers: 10 ms CPU per HTTP request and per cron trigger, 50 subrequests per invocation
 *    (https://developers.cloudflare.com/workers/platform/limits/)
 *  - Queues: 10,000 operations per day, about 3 per message (write, read, delete), 24 hour retention
 *    (https://developers.cloudflare.com/queues/platform/pricing/ and /limits/)
 * Nothing here talks to Cloudflare. Batch sizes are STARTING VALUES derived from local Node timings
 * (apps/server/scripts/bench-data-exchange.ts), which are not Workers timings. They must be confirmed
 * on a deployed Worker before anyone states them as capacity.
 */

export const FREE_PLAN = {
  cpuMsPerInvocation: 10,
  subrequestsPerInvocation: 50,
  queueOpsPerDay: 10_000,
  queueOpsPerMessage: 3,
  queueRetentionHours: 24,
} as const

/** Headroom kept free for the DB driver, JSON, auth and the response. Not measured here. */
export const SAFETY = {
  /** Share of the CPU limit the pure batch work may use (the rest is for everything we cannot measure locally). */
  cpuShare: 0.2,
  /** Subrequests kept unused. */
  subrequestReserve: 10,
  /** Share of the daily queue operations kept for retries and the sweep. */
  queueReserveShare: 0.3,
} as const

/** Rows one invocation may process, from a measured cost per row. Never below 1, never above `cap`. */
export function rowsForCpuBudget(msPerRow: number, cap: number): number {
  if (!(msPerRow > 0)) return 1
  const budget = FREE_PLAN.cpuMsPerInvocation * SAFETY.cpuShare
  return Math.max(1, Math.min(cap, Math.floor(budget / msPerRow)))
}

/** Counts calls that cost a subrequest. `spend` returns false once the invocation must stop and hand over. */
export class SubrequestBudget {
  private used = 0
  constructor(private readonly limit: number = FREE_PLAN.subrequestsPerInvocation - SAFETY.subrequestReserve) {}
  spend(n = 1): boolean {
    if (this.used + n > this.limit) return false
    this.used += n
    return true
  }
  get remaining(): number {
    return this.limit - this.used
  }
}

/** Messages the queue may carry today, keeping a reserve for retries. `opsUsed` comes from the day's counter. */
export function queueMessagesLeft(opsUsed: number): number {
  const usable = Math.floor(FREE_PLAN.queueOpsPerDay * (1 - SAFETY.queueReserveShare))
  return Math.max(0, Math.floor((usable - Math.max(0, opsUsed)) / FREE_PLAN.queueOpsPerMessage))
}

/**
 * A message older than the retention is gone, so the database job row is the source of truth. A job
 * whose last advance is older than this is treated as having lost its message and is re-enqueued.
 */
export const LOST_MESSAGE_AFTER_SECONDS = 23 * 3600
