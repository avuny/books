import { and, eq, isNull, lte } from "@avuny/db"
import {
  organizationEntitlements,
  organizationInvitations,
  organizations,
  platformInvites,
  type DB,
} from "@avuny/db"
import { recomputeEntitlements } from "@avuny/entitlements"
import { z } from "@avuny/zod"
import type { JobDefinition } from "./platform-job.dispatcher.js"

const noParams = z.object({}).strict()

export interface DriftEntry {
  orgId: string
  code: string
  /** The stored snapshot's version, or null when the organization has none yet. */
  storedVersion: number | null
}

export interface DriftReport {
  checked: number
  drifted: DriftEntry[]
}

/**
 * Entitlement drift check (PLATFORM-ADMIN-SPEC 7.2, SPEC 10). Recomputes each organization's
 * snapshot from its current inputs and compares it with the stored one, writing nothing. A
 * mismatch means an input changed without its recompute, so the report points at a bug; the job
 * never repairs it, because a repair would hide which write went missing.
 *
 * Each organization is recomputed at its stored snapshot's `computedAt`, not at the run's time.
 * Some rules are date-gated (an override is ignored once `expiresAt` passes, a trial stops
 * counting once it ends), and the jobs that own those states recompute on their own schedule:
 * `override.expiry` is hourly, so an override that expired at 03:20 is still in the stored
 * snapshot until 04:00. Recomputing at run time would report that correct snapshot as drift and
 * turn the run red for work another job has not reached yet. At `computedAt`, a difference means
 * an input really changed without its recompute, which is what this job exists to find.
 */
export async function checkEntitlementDrift(
  db: DB,
  now: Date
): Promise<DriftReport> {
  const orgs = await db
    .select({
      id: organizations.id,
      code: organizations.code,
      computedAt: organizationEntitlements.computedAt,
    })
    .from(organizations)
    .leftJoin(
      organizationEntitlements,
      eq(organizationEntitlements.orgId, organizations.id)
    )
    .where(isNull(organizations.deletedAt))
  const drifted: DriftEntry[] = []
  for (const org of orgs) {
    const r = await recomputeEntitlements(db, org.id, {
      now: org.computedAt ?? now,
      cause: "drift_check",
      dryRun: true,
    })
    if (r.changed)
      drifted.push({
        orgId: org.id,
        code: org.code,
        storedVersion: r.previousVersion,
      })
  }
  return { checked: orgs.length, drifted }
}

export interface InviteCleanupReport {
  tenantExpired: number
  adminDeleted: number
}

/**
 * Invite cleanup (PLATFORM-ADMIN-SPEC 7.2). Tenant invitations stay as history, so a lapsed one is
 * flipped to `expired`: the partial unique indexes only look at `pending`, and that flip is what
 * lets the same person be invited again. Admin invitations have no status column, so an expired
 * one that was never accepted is deleted; revoked rows stay because the revocation is a fact
 * someone recorded.
 */
export async function cleanupInvites(
  db: DB,
  now: Date
): Promise<InviteCleanupReport> {
  const expired = await db
    .update(organizationInvitations)
    .set({ status: "expired" })
    .where(
      and(
        eq(organizationInvitations.status, "pending"),
        lte(organizationInvitations.expiresAt, now)
      )
    )
    .returning({ id: organizationInvitations.id })
  const deleted = await db
    .delete(platformInvites)
    .where(
      and(
        lte(platformInvites.expiresAt, now),
        isNull(platformInvites.acceptedAt),
        isNull(platformInvites.revokedAt)
      )
    )
    .returning({ id: platformInvites.id })
  return { tenantExpired: expired.length, adminDeleted: deleted.length }
}

export const createMaintenanceJobs = (): JobDefinition[] => [
  {
    key: "entitlement.drift_check",
    description:
      "Recomputes every organization's entitlements and reports the ones that no longer match their stored snapshot. Never fixes them.",
    defaultSchedule: "0 3 * * *",
    paramsSchema: noParams,
    defaultParams: {},
    run: async ({ db, now }) => {
      const r = await checkEntitlementDrift(db, now)
      if (r.drifted.length === 0) return r.checked
      // A failed run is how the jobs screen shows a problem (A6-04): the report goes in the
      // run's error, and processed stays 0 because nothing was processed, only read.
      const named = r.drifted
        .slice(0, 5)
        .map((d) =>
          d.storedVersion === null
            ? `${d.code} (no snapshot)`
            : `${d.code} (v${d.storedVersion})`
        )
        .join(", ")
      const more =
        r.drifted.length > 5 ? ` and ${r.drifted.length - 5} more` : ""
      throw new Error(
        `${r.drifted.length} of ${r.checked} organizations drifted from their stored snapshot: ${named}${more}. Reported only, nothing was changed.`
      )
    },
  },
  {
    key: "invite.cleanup",
    description:
      "Expires tenant invitations that lapsed and deletes admin invitations whose time ran out.",
    defaultSchedule: "0 5 * * *",
    paramsSchema: noParams,
    defaultParams: {},
    run: async ({ db, now }) => {
      const r = await cleanupInvites(db, now)
      return r.tenantExpired + r.adminDeleted
    },
  },
]
