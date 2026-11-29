import { and, eq, inArray } from "drizzle-orm"
import { SUBSCRIPTION_LIVE_STATUSES } from "@avuny/contracts/entitlement"
import { planVersions, subscriptions, type DB, type Tx } from "@avuny/db"
import { diffVersions, hasLoss, type KeyChange } from "./plan-diff.js"
import { loadKeyInfo, loadVersionEntries } from "./plan-keys.js"
import { recomputeEntitlements } from "./recompute.js"

type Exec = DB | Tx

/**
 * How a published change reaches existing subscribers (Q20, PLATFORM-ADMIN-SPEC 4.3).
 * - Gains only: the subscriber moves to the new version at once.
 * - Any loss: the subscriber stays on the version it was sold and gets the new one as `pending`;
 *   meanwhile entitlements are the more generous of the two (recompute), and the move happens at
 *   renewal (`applyPendingAtRenewal`). `applyNow` moves everyone at once (publish_now, with a reason).
 * Unpinned subscribers are pinned to the previous published version first, so nobody follows the
 * plan's published version by accident.
 */

export interface PropagateOptions {
  newVersionId: string
  /** The version that was published until now. Without one there is nobody to protect. */
  previousVersionId: string | null
  applyNow?: boolean
  now?: Date
}

export interface PropagateResult {
  movedNow: number
  waitingForRenewal: number
}

const live = [...SUBSCRIPTION_LIVE_STATUSES]

export async function propagatePublish(
  tx: Exec,
  planId: string,
  options: PropagateOptions
): Promise<PropagateResult> {
  const result: PropagateResult = { movedNow: 0, waitingForRenewal: 0 }
  const subs = await tx
    .select()
    .from(subscriptions)
    .where(
      and(eq(subscriptions.planId, planId), inArray(subscriptions.status, live))
    )
  const keys = await loadKeyInfo(tx)
  const newEntries = await loadVersionEntries(tx, options.newVersionId)
  const cache = new Map<
    string,
    Awaited<ReturnType<typeof loadVersionEntries>>
  >()
  const entriesOf = async (id: string) => {
    if (!cache.has(id)) cache.set(id, await loadVersionEntries(tx, id))
    return cache.get(id)!
  }

  for (const sub of subs) {
    const pinned = sub.planVersionId ?? options.previousVersionId
    if (!pinned || pinned === options.newVersionId) continue
    const changes = diffVersions(await entriesOf(pinned), newEntries, keys)
    const move = options.applyNow || !hasLoss(changes)
    await tx
      .update(subscriptions)
      .set(
        move
          ? { planVersionId: options.newVersionId, pendingPlanVersionId: null }
          : {
              planVersionId: pinned,
              pendingPlanVersionId: options.newVersionId,
            }
      )
      .where(eq(subscriptions.id, sub.id))
    if (move) result.movedNow++
    else result.waitingForRenewal++
    await recomputeEntitlements(tx, sub.orgId, {
      now: options.now,
      cause: "plan_published",
      reason: options.applyNow ? "applied now" : undefined,
    })
  }
  return result
}

/** Called when a subscription renews: the pending version becomes the pinned one. */
export async function applyPendingAtRenewal(
  tx: Exec,
  subscriptionId: string,
  now?: Date
): Promise<boolean> {
  const [sub] = await tx
    .select()
    .from(subscriptions)
    .where(eq(subscriptions.id, subscriptionId))
  if (!sub?.pendingPlanVersionId) return false
  await tx
    .update(subscriptions)
    .set({
      planVersionId: sub.pendingPlanVersionId,
      pendingPlanVersionId: null,
    })
    .where(eq(subscriptions.id, subscriptionId))
  await recomputeEntitlements(tx, sub.orgId, {
    now,
    cause: "renewal_plan_change",
  })
  return true
}

export interface ImpactPreview {
  subscribers: number
  /** Move at once: nothing is lost for them. */
  gainOnly: number
  /** Would lose something: wait for renewal unless applied now. */
  losing: number
  unchanged: number
  changes: KeyChange[]
}

/** What publishing the open draft would do to the plan's current subscribers (PAC5). */
export async function previewImpact(
  tx: Exec,
  planId: string
): Promise<ImpactPreview | null> {
  const versions = await tx
    .select()
    .from(planVersions)
    .where(eq(planVersions.planId, planId))
  const draft = versions.find((v) => v.status === "draft")
  const published = versions.find((v) => v.status === "published")
  if (!draft) return null
  const keys = await loadKeyInfo(tx)
  const next = await loadVersionEntries(tx, draft.id)
  const current = published ? await loadVersionEntries(tx, published.id) : {}
  const changes = diffVersions(current, next, keys)
  const subs = await tx
    .select()
    .from(subscriptions)
    .where(
      and(eq(subscriptions.planId, planId), inArray(subscriptions.status, live))
    )
  const out: ImpactPreview = {
    subscribers: subs.length,
    gainOnly: 0,
    losing: 0,
    unchanged: 0,
    changes,
  }
  const cache = new Map<
    string,
    Awaited<ReturnType<typeof loadVersionEntries>>
  >()
  for (const sub of subs) {
    const pinned = sub.planVersionId ?? published?.id
    if (!pinned) continue
    if (!cache.has(pinned))
      cache.set(pinned, await loadVersionEntries(tx, pinned))
    const d = diffVersions(cache.get(pinned)!, next, keys)
    if (d.length === 0) out.unchanged++
    else if (hasLoss(d)) out.losing++
    else out.gainOnly++
  }
  return out
}
