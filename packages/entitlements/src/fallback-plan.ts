import { and, desc, eq } from "drizzle-orm"
import { FALLBACK_PLAN_CODE } from "@avuny/contracts/entitlement"
import { planVersions, plans, subscriptions, type DB, type Tx } from "@avuny/db"
import { diffVersions } from "./plan-diff.js"
import { loadKeyInfo, loadVersionEntries } from "./plan-keys.js"

type Exec = DB | Tx

/**
 * Does the plan this organization is losing grant more than the plan a lapsed organization falls
 * back to?
 *
 * SPEC 3.2 and R8: an expired or canceled subscription falls back to the default plan, and the
 * organization is `restricted` only for what exceeds it — everything else stays `full`. The
 * lifecycle needs that answer before it writes the new access state, so it asks here.
 *
 * Nothing computed it before #2139. `deriveAccessState` was always handed `false`, so every
 * canceled or expired organization resolved to `full`, and `full` turns the modules it no longer
 * has into `locked` rather than `winding_down` — the customer lost the read and export the same
 * rule promises, the opposite of "restricted only for what exceeds the default plan". A lapsed
 * *trial* was unaffected: it is read only outright (#188) and never consults this.
 *
 * The comparison is plan version against plan version, both read through the same loader, so a key
 * neither plan declares (a core module that every organization always has) cannot look like a gain.
 * Add-ons and admin overrides are deliberately outside it: they are grants on top of a plan, and the
 * question here is what the plan itself gave the organization before it lapsed.
 */

/** The published version of a plan, which is what a subscription without a pin resolves to (Q20). */
async function publishedVersionId(
  tx: Exec,
  planId: string
): Promise<string | null> {
  const [version] = await tx
    .select({ id: planVersions.id })
    .from(planVersions)
    .where(
      and(eq(planVersions.planId, planId), eq(planVersions.status, "published"))
    )
  return version?.id ?? null
}

/** The published version of the plan a lapsed organization falls back to. */
async function fallbackVersionId(tx: Exec): Promise<string | null> {
  const [plan] = await tx
    .select({ id: plans.id })
    .from(plans)
    .where(eq(plans.code, FALLBACK_PLAN_CODE))
  return plan ? publishedVersionId(tx, plan.id) : null
}

/**
 * True when the organization's plan grants more than the fallback plan on any catalog key. No live
 * subscription, no published version, or the same version on both sides answers `false`: there is
 * nothing above the fallback plan to restrict.
 */
export async function orgExceedsFallbackPlan(
  tx: Exec,
  orgId: string
): Promise<boolean> {
  const [sub] = await tx
    .select({
      planId: subscriptions.planId,
      planVersionId: subscriptions.planVersionId,
    })
    .from(subscriptions)
    // The newest subscription whatever its status, not just a live one: the question is what the
    // plan the organization is losing granted, and an ended row is exactly the case that asks it.
    .where(eq(subscriptions.orgId, orgId))
    .orderBy(desc(subscriptions.createdAt))
    .limit(1)
  // No subscription row at all answers `false`: an organization that never subscribed has nothing
  // above the fallback plan to restrict. A row of any status is read, which is what lets the
  // platform-server unsuspend path ask the same question about a `canceled` organization.
  if (!sub) return false

  const versionId =
    sub.planVersionId ?? (await publishedVersionId(tx, sub.planId))
  if (!versionId) return false

  // No published fallback plan answers `false`, which reads as "nothing to restrict" — the one
  // condition under which this fix is inert. Every database the system-plan seed has touched has
  // `free` published, so the branch is unreachable there; a database without it is broken in larger
  // ways than this flag (agent-002 named it on the record, agent-001 asked for it to stay visible).
  const fallbackId = await fallbackVersionId(tx)
  if (!fallbackId || fallbackId === versionId) return false

  const [orgEntries, fallbackEntries, keys] = await Promise.all([
    loadVersionEntries(tx, versionId),
    loadVersionEntries(tx, fallbackId),
    loadKeyInfo(tx),
  ])
  return diffVersions(fallbackEntries, orgEntries, keys).some(
    (c) => c.kind === "gain"
  )
}
