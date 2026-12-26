import { eq } from "drizzle-orm"
import type { AccessState } from "@avuny/contracts/entitlement"
import {
  organizations,
  platformSettings,
  subscriptions,
  type DB,
  type Tx,
} from "@avuny/db"
import { applyPendingAtRenewal } from "./plan-propagation.js"
import { orgExceedsFallbackPlan } from "./fallback-plan.js"
import { recomputeEntitlements } from "./recompute.js"
import {
  applySubscriptionEvent,
  deriveAccessState,
  type LifecycleEffect,
  type LifecyclePolicy,
  type SubscriptionEvent,
  type SubscriptionState,
} from "./subscription-machine.js"

type Exec = DB | Tx

export const LIFECYCLE_SETTING_KEY = "billing.lifecycle"

/** Fallback when no `billing.lifecycle` row exists. The admin app stores overrides as data. */
export const DEFAULT_LIFECYCLE_POLICY: LifecyclePolicy = { graceDays: 7 }

export async function loadLifecyclePolicy(tx: Exec): Promise<LifecyclePolicy> {
  const [row] = await tx
    .select({ value: platformSettings.value })
    .from(platformSettings)
    .where(eq(platformSettings.key, LIFECYCLE_SETTING_KEY))
  const v = row?.value as { graceDays?: unknown } | undefined
  const graceDays =
    typeof v?.graceDays === "number" && v.graceDays >= 0
      ? v.graceDays
      : undefined
  return { graceDays: graceDays ?? DEFAULT_LIFECYCLE_POLICY.graceDays }
}

export interface TransitionOptions {
  policy?: LifecyclePolicy
  /** Pluggable side effects (notices, dunning mail). Entitlement effects run here, not in the hook. */
  onEffect?: (
    effect: LifecycleEffect,
    ctx: { subscriptionId: string; orgId: string }
  ) => Promise<void> | void
  /** True when the organization exceeds the default plan's entitlements. */
  overDefaultPlan?: boolean
  cause?: string
}

export type TransitionOutcome =
  | {
      ok: true
      status: string
      effects: LifecycleEffect[]
      ignored: boolean
      accessState: AccessState
    }
  | {
      ok: false
      code: "SUBSCRIPTION_NOT_FOUND" | "INVALID_TRANSITION"
      detail?: string
    }

/**
 * Apply one lifecycle event to a stored subscription inside the caller's transaction: lock the row,
 * run the pure machine, persist, run entitlement effects, store the derived access state and bump
 * the snapshot (R5). Provider-agnostic: payment webhooks, admin actions and cron jobs all call this.
 */
export async function transitionSubscription(
  tx: Exec,
  subscriptionId: string,
  event: SubscriptionEvent,
  options: TransitionOptions = {}
): Promise<TransitionOutcome> {
  const [sub] = await tx
    .select()
    .from(subscriptions)
    .where(eq(subscriptions.id, subscriptionId))
    .for("update")
  if (!sub) return { ok: false, code: "SUBSCRIPTION_NOT_FOUND" }
  const policy = options.policy ?? (await loadLifecyclePolicy(tx))
  // SPEC 3.2, R8: an ending subscription is restricted only for what exceeds the fallback plan, and
  // that is a fact about the organization's entitlements, not a caller's default. Every caller used
  // to leave this unset, which made the flag always false and the rule never fire (#2139).
  const overDefaultPlan =
    options.overDefaultPlan ?? (await orgExceedsFallbackPlan(tx, sub.orgId))
  const state: SubscriptionState = {
    status: sub.status,
    trialEndsAt: sub.trialEndsAt,
    trialLapsedAt: sub.trialLapsedAt,
    currentPeriodStart: sub.currentPeriodStart,
    currentPeriodEnd: sub.currentPeriodEnd,
    cancelAtPeriodEnd: sub.cancelAtPeriodEnd,
    canceledAt: sub.canceledAt,
    pastDueSince: sub.pastDueSince,
    lastEventAt: sub.lastEventAt,
  }
  const result = applySubscriptionEvent(state, event)
  if (!result.ok)
    return {
      ok: false,
      code: "INVALID_TRANSITION",
      detail: `${result.from} + ${result.event}`,
    }

  const [org] = await tx
    .select({ status: organizations.status })
    .from(organizations)
    .where(eq(organizations.id, sub.orgId))
  const orgSuspended = org?.status === "suspended"
  const accessOf = (s: SubscriptionState) =>
    deriveAccessState(
      {
        state: s,
        orgSuspended,
        overDefaultPlan,
        now: event.at,
      },
      policy
    )

  if (result.ignored) {
    return {
      ok: true,
      status: sub.status,
      effects: [],
      ignored: true,
      accessState: accessOf(result.state),
    }
  }
  const n = result.state
  await tx
    .update(subscriptions)
    .set({
      status: n.status,
      trialEndsAt: n.trialEndsAt,
      trialLapsedAt: n.trialLapsedAt,
      currentPeriodStart: n.currentPeriodStart,
      currentPeriodEnd: n.currentPeriodEnd,
      cancelAtPeriodEnd: n.cancelAtPeriodEnd,
      canceledAt: n.canceledAt,
      pastDueSince: n.pastDueSince,
      lastEventAt: n.lastEventAt,
    })
    .where(eq(subscriptions.id, subscriptionId))

  if (result.effects.includes("apply_pending_plan_version")) {
    await applyPendingAtRenewal(tx, subscriptionId, event.at)
  }
  const accessState = accessOf(n)
  // Dead subscriptions drop out of the live set, so the snapshot falls back to the default plan (R8).
  await recomputeEntitlements(tx, sub.orgId, {
    now: event.at,
    cause: options.cause ?? `subscription_${event.type}`,
    accessState,
  })
  for (const effect of result.effects) {
    await options.onEffect?.(effect, { subscriptionId, orgId: sub.orgId })
  }
  return {
    ok: true,
    status: n.status,
    effects: result.effects,
    ignored: false,
    accessState,
  }
}
