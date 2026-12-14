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
        | "TRIAL_NOT_ELIGIBLE"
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
  /**
   * Trial length in days, overriding the plan's own `trialDays`.
   *
   * The creation path passes the platform's configured new-organization length (#1089), because
   * `NewOrgDefaults.trialDays` is documented as "days of trial a new organization gets" and the
   * admin screen that sets it has to mean something. An explicit purchase passes nothing, so the
   * plan's own number governs there. 0 means no trial, the same as the setting does.
   */
  trialDays?: number
  /**
   * Refuse to start at all when a trial was asked for and the organization cannot get one - the
   * owner already used their trial on another organization (Q11), or this organization did. Used by
   * the creation path (#1089): a subscription with no trial has no period end and nothing for the
   * lifecycle sweep (#188) to act on, so starting one on a paid plan would hand out the plan for
   * free and indefinitely. Callers that are selling a subscription leave this false and get a
   * non-trial subscription as before.
   */
  requireTrial?: boolean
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

  const trialDays = o.trialDays ?? plan.trialDays
  const eligibleForTrial = trialDays > 0 && !org.trialUsedAt && !(await ownerHadTrial(tx, o.orgId))
  // Asked for a trial, cannot have one: start nothing rather than start a subscription that never
  // ends. Checked before the writes below so no row, snapshot or audit entry is left behind.
  if (o.requireTrial === true && trialDays > 0 && !eligibleForTrial) {
    return { ok: false, code: "TRIAL_NOT_ELIGIBLE" }
  }
  const trial = (o.allowTrial ?? true) && eligibleForTrial
  // Everything below writes. Run it in its own unit so a failure leaves nothing behind (#860):
  // on a caller's transaction this is a savepoint, so the caller's own writes (and the organization
  // lock taken above) stay in place; on a bare connection it is a real transaction. A failed trial
  // transition must not burn the organization's one trial (#204 item 3) and must not leave a
  // half-started subscription, entitlement snapshot or audit row behind, and neither must a throw.
  const unit = tx as Tx
  try {
    return await unit.transaction(async (sp): Promise<StartResult> => {
      const [sub] = await sp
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
        trialEndsAt = new Date(now.getTime() + trialDays * DAY_MS)
        const started = await transitionSubscription(
          sp,
          sub!.id,
          { type: "trial_started", at: now, trialEndsAt },
          {
            cause: "trial_started",
          }
        )
        if (!started.ok) throw new StartRolledBack()
        await sp
          .update(organizations)
          .set({ trialUsedAt: now })
          .where(eq(organizations.id, o.orgId))
      } else {
        await recomputeEntitlements(sp, o.orgId, {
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
    })
  } catch (e) {
    if (e instanceof StartRolledBack)
      return { ok: false, code: "TRANSITION_FAILED" }
    throw e
  }
}

/** Thrown inside the start unit to roll it back; never leaves this module. */
class StartRolledBack extends Error {}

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
