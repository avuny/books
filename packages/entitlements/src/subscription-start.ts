import { and, eq, inArray, isNotNull } from "drizzle-orm"
import { SUBSCRIPTION_LIVE_STATUSES } from "@avuny/contracts/entitlement"
import {
  organizationUsers,
  organizations,
  planVersions,
  plans,
  subscriptions,
  type DB,
  type Tx,
} from "@avuny/db"
import { diffVersions, hasLoss, type KeyChange } from "./plan-diff.js"
import { loadKeyInfo, loadVersionEntries } from "./plan-keys.js"
import { recomputeEntitlements } from "./recompute.js"
import { transitionSubscription } from "./subscription-lifecycle.js"

type Exec = DB | Tx
const DAY_MS = 86_400_000

export type StartResult =
  | {
      ok: true
      subscriptionId: string
      status: "created" | "trialing"
      trialEndsAt: Date | null
    }
  | {
      ok: false
      code:
        | "PLAN_NOT_FOUND"
        | "PLAN_NOT_PUBLISHED"
        | "ORG_NOT_FOUND"
        | "ALREADY_SUBSCRIBED"
        | "TRANSITION_FAILED"
    }

/**
 * Q11 (owner decision): one trial per owner. True when this organization's owner also owns any
 * organization that already used a trial, so a second organization never gets another one.
 */
export async function ownerHadTrial(tx: Exec, orgId: string): Promise<boolean> {
  const [owner] = await tx
    .select({ userId: organizationUsers.userId })
    .from(organizationUsers)
    .where(
      and(
        eq(organizationUsers.orgId, orgId),
        eq(organizationUsers.type, "owner")
      )
    )
  if (!owner) return false
  const [hit] = await tx
    .select({ id: organizations.id })
    .from(organizationUsers)
    .innerJoin(organizations, eq(organizations.id, organizationUsers.orgId))
    .where(
      and(
        eq(organizationUsers.userId, owner.userId),
        eq(organizationUsers.type, "owner"),
        isNotNull(organizations.trialUsedAt)
      )
    )
    .limit(1)
  return !!hit
}

export interface StartOptions {
  orgId: string
  planId: string
  now?: Date
  /** Set false to start without a trial even when the organization is eligible. */
  allowTrial?: boolean
  /** Admin back office writes the reason into the snapshot audit (R22). */
  reason?: string
}

/**
 * Start a subscription on a plan (S5-02, R21). Pins the current published version. A trial starts
 * when the plan has `trialDays`, the organization has not used its trial (`trialUsedAt`) and its owner has not used one on any other organization (Q11).
 * Provider-agnostic: the plan, trial length and eligibility are all data.
 */
export async function startSubscription(
  tx: Exec,
  o: StartOptions
): Promise<StartResult> {
  const now = o.now ?? new Date()
  const [org] = await tx
    .select()
    .from(organizations)
    .where(eq(organizations.id, o.orgId))
    .for("update")
  if (!org) return { ok: false, code: "ORG_NOT_FOUND" }
  const [plan] = await tx.select().from(plans).where(eq(plans.id, o.planId))
  if (!plan) return { ok: false, code: "PLAN_NOT_FOUND" }
  const [version] = await tx
    .select()
    .from(planVersions)
    .where(
      and(
        eq(planVersions.planId, o.planId),
        eq(planVersions.status, "published")
      )
    )
  if (!version) return { ok: false, code: "PLAN_NOT_PUBLISHED" }
  const [live] = await tx
    .select({ id: subscriptions.id })
    .from(subscriptions)
    .where(
      and(
        eq(subscriptions.orgId, o.orgId),
        inArray(subscriptions.status, [...SUBSCRIPTION_LIVE_STATUSES])
      )
    )
  if (live) return { ok: false, code: "ALREADY_SUBSCRIBED" }

  const trial =
    (o.allowTrial ?? true) &&
    plan.trialDays > 0 &&
    !org.trialUsedAt &&
    !(await ownerHadTrial(tx, o.orgId))
  const [sub] = await tx
    .insert(subscriptions)
    .values({
      orgId: o.orgId,
      planId: o.planId,
      planVersionId: version.id,
      status: "created",
    })
    .returning({ id: subscriptions.id })
  let trialEndsAt: Date | null = null
  if (trial) {
    trialEndsAt = new Date(now.getTime() + plan.trialDays * DAY_MS)
    const started = await transitionSubscription(
      tx,
      sub!.id,
      { type: "trial_started", at: now, trialEndsAt },
      {
        cause: "trial_started",
      }
    )
    // A failed transition must not burn the organization's one trial (#204 item 3), and must not
    // leave a half-started subscription behind.
    if (!started.ok) {
      await tx.delete(subscriptions).where(eq(subscriptions.id, sub!.id))
      return { ok: false, code: "TRANSITION_FAILED" }
    }
    await tx
      .update(organizations)
      .set({ trialUsedAt: now })
      .where(eq(organizations.id, o.orgId))
  } else {
    await recomputeEntitlements(tx, o.orgId, {
      now,
      cause: "subscription_created",
      reason: o.reason,
    })
  }
  return {
    ok: true,
    subscriptionId: sub!.id,
    status: trial ? "trialing" : "created",
    trialEndsAt,
  }
}

export interface DowngradePreview {
  fromPlanId: string
  toPlanId: string
  /** Everything that changes. Losses become winding down or over limit at period end (R17). */
  changes: KeyChange[]
  losses: KeyChange[]
  hasLoss: boolean
}

/** Exactly what would change if this subscription moved to another plan (R17), before confirming. */
export async function previewPlanChange(
  tx: Exec,
  subscriptionId: string,
  targetPlanId: string,
  orgId: string
): Promise<DowngradePreview | null> {
  const [sub] = await tx
    .select()
    .from(subscriptions)
    .where(eq(subscriptions.id, subscriptionId))
  // Scoped to the organization: a subscription id from another organization gets no preview.
  if (!sub || sub.orgId !== orgId) return null
  const published = async (planId: string) =>
    (
      await tx
        .select({ id: planVersions.id })
        .from(planVersions)
        .where(
          and(
            eq(planVersions.planId, planId),
            eq(planVersions.status, "published")
          )
        )
    )[0]?.id
  const fromId = sub.planVersionId ?? (await published(sub.planId))
  const toId = await published(targetPlanId)
  if (!fromId || !toId) return null
  const keys = await loadKeyInfo(tx)
  const changes = diffVersions(
    await loadVersionEntries(tx, fromId),
    await loadVersionEntries(tx, toId),
    keys
  )
  return {
    fromPlanId: sub.planId,
    toPlanId: targetPlanId,
    changes,
    losses: changes.filter((c) => c.kind === "loss"),
    hasLoss: hasLoss(changes),
  }
}
