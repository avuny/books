import { and, isNotNull, lte } from "@avuny/db"
import { organizationEntitlementOverrides } from "@avuny/db"
import { z } from "@avuny/zod"
import { recomputeEntitlements, runLifecycleSweep } from "@avuny/entitlements"
import { senderFromEnv } from "../platform-notification/platform-notification.sender.js"
import { createMaintenanceJobs } from "./platform-job.maintenance.js"
import { createReminderJobs } from "./platform-job.reminders.js"
import { createUsageJobs } from "./platform-job.usage.js"
import {
  createJobRegistry,
  type JobDefinition,
} from "./platform-job.dispatcher.js"

const noParams = z.object({}).strict()

/** Trials ending, cancellations reaching period end, grace windows expiring (S5-04). */
const lifecycleSweep: JobDefinition = {
  key: "subscription.lifecycle_sweep",
  description:
    "Ends due trials and cancellations, and restricts organizations whose grace window passed.",
  defaultSchedule: "*/15 * * * *",
  paramsSchema: noParams,
  defaultParams: {},
  run: async ({ db, now }) => {
    const r = await runLifecycleSweep(db, now)
    if (r.errors.length > 0) {
      throw new Error(
        `${r.errors.length} subscriptions failed: ${r.errors[0]!.error}`
      )
    }
    return r.trialsEnded + r.periodsEnded + r.graceExpired
  },
}

/** Removes expired overrides and recomputes the affected snapshots (PLATFORM-ADMIN-SPEC 7.2). */
const overrideExpiry: JobDefinition = {
  key: "override.expiry",
  description:
    "Removes expired entitlement overrides and recomputes snapshots.",
  defaultSchedule: "0 * * * *",
  paramsSchema: noParams,
  defaultParams: {},
  run: async ({ db, now }) => {
    const gone = await db
      .delete(organizationEntitlementOverrides)
      .where(
        and(
          isNotNull(organizationEntitlementOverrides.expiresAt),
          lte(organizationEntitlementOverrides.expiresAt, now)
        )
      )
      .returning({ orgId: organizationEntitlementOverrides.orgId })
    const orgs = [...new Set(gone.map((g) => g.orgId))]
    for (const orgId of orgs) {
      await recomputeEntitlements(db, orgId, { now, cause: "override_expired" })
    }
    return gone.length
  },
}

/** Handlers that exist in code. Add a job here and it appears in the admin app on the next tick. */
export const platformJobRegistry = createJobRegistry([
  lifecycleSweep,
  overrideExpiry,
  ...createReminderJobs(() => senderFromEnv()),
  ...createUsageJobs(() => senderFromEnv()),
  ...createMaintenanceJobs(),
])
