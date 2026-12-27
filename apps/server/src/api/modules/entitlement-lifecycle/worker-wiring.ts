import { runLifecycleSweep } from "@avuny/entitlements"

import { db } from "../../db.js"

/** The books worker's quarter-hour tick, which the lifecycle sweep shares with the data-exchange jobs. */
export const LIFECYCLE_SWEEP_CRON = "*/15 * * * *"

const log = (event: string, data: Record<string, unknown>) =>
  console.log(JSON.stringify({ event, ...data }))

type Sweep = (now: Date) => Promise<{
  trialsEnded: number
  periodsEnded: number
  graceExpired: number
  errors: { subscriptionId: string; error: string }[]
}>

/**
 * The subscription lifecycle sweep on the books worker (#2239).
 *
 * The sweep existed and was correct; it just only ever ran from the platform worker's tick, so a
 * stack that runs the books worker without it never ended a trial, and the stored entitlement
 * snapshot kept saying `full` while the trial had passed. This worker is the one the product
 * actually runs, so the sweep runs here too.
 *
 * It never claims the cron: the data-exchange queue sweep owns the quarter-hour tick and returns a value
 * the Worker chains on, so this handler runs first and returns nothing. Running the sweep twice,
 * here and on the platform worker, is safe - it selects only `trialing` rows whose end has passed,
 * and after the first run the row is no longer `trialing`.
 *
 * A failed sweep throws after logging, following the reconciliation workers: the ops alert path
 * reads Worker outcomes, not log lines (`docs/ops/prod-monitoring.md`), and a run that only logged
 * would look successful.
 */
export function createLifecycleScheduled(
  sweep: Sweep = (now) => runLifecycleSweep(db, now)
) {
  return async function scheduled(controller: { cron: string; scheduledTime?: number }): Promise<void> {
    if (controller.cron !== LIFECYCLE_SWEEP_CRON) return
    const now = controller.scheduledTime ? new Date(controller.scheduledTime) : new Date()
    let out: Awaited<ReturnType<Sweep>>
    try {
      out = await sweep(now)
    } catch (error) {
      log("entitlement.lifecycle_sweep.crashed", {
        reason: error instanceof Error ? error.message : String(error),
      })
      throw error
    }
    const counts = {
      trialsEnded: out.trialsEnded,
      periodsEnded: out.periodsEnded,
      graceExpired: out.graceExpired,
      failed: out.errors.length,
    }
    if (out.errors.length > 0) {
      log("entitlement.lifecycle_sweep.failed", { ...counts, first: out.errors[0] })
      throw new Error(
        `lifecycle sweep: ${out.errors.length} subscription(s) failed (${out.errors[0]!.subscriptionId}: ${out.errors[0]!.error})`
      )
    }
    log("entitlement.lifecycle_sweep.ok", counts)
  }
}

export const entitlementLifecycleWorker = { scheduled: createLifecycleScheduled() }
