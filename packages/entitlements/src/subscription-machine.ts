import type {
  AccessState,
  SubscriptionStatus,
} from "@avuny/contracts/entitlement"

/**
 * Subscription state machine (S5-01, SPEC 3.1 and 3.2). Pure and provider-agnostic: it knows no
 * gateway and no storage. The caller loads a `SubscriptionState`, passes an event, and persists the
 * returned state and effects in one transaction. Policy values (grace length, trial length) are
 * injected, because they are platform settings and never constants (owner rule: nothing hardcoded).
 */

export interface SubscriptionState {
  status: SubscriptionStatus
  trialEndsAt: Date | null
  /**
   * When the trial lapsed without payment (#188). `canceled` and `expired` are shared endings, so
   * this records which one happened: a lapsed trial keeps the organization read only, while the
   * dunning path falls back to the default plan.
   */
  trialLapsedAt: Date | null
  currentPeriodStart: Date | null
  currentPeriodEnd: Date | null
  cancelAtPeriodEnd: boolean
  canceledAt: Date | null
  /** When `past_due` began. Grace is measured from here. */
  pastDueSince: Date | null
  lastEventAt: Date | null
}

export interface LifecyclePolicy {
  /** Days a `past_due` subscription keeps full access before it becomes `restricted`. */
  graceDays: number
}

export type SubscriptionEvent =
  | { type: "trial_started"; at: Date; trialEndsAt: Date }
  | { type: "payment_succeeded"; at: Date; periodStart: Date; periodEnd: Date }
  | { type: "payment_failed"; at: Date }
  | { type: "cancel_requested"; at: Date; immediately?: boolean }
  | { type: "resume_requested"; at: Date }
  | { type: "period_ended"; at: Date }
  | { type: "trial_ended"; at: Date }
  | { type: "expire"; at: Date }

export type LifecycleEffect =
  | "apply_pending_plan_version"
  | "downgrade_to_default_plan"
  | "notify_payment_failed"
  | "notify_trial_ended"
  | "notify_canceled"

export type TransitionResult =
  | {
      ok: true
      state: SubscriptionState
      effects: LifecycleEffect[]
      ignored?: false
    }
  | {
      ok: true
      state: SubscriptionState
      effects: []
      ignored: true
      reason: "stale" | "noop"
    }
  | {
      ok: false
      code: "INVALID_TRANSITION"
      from: SubscriptionStatus
      event: SubscriptionEvent["type"]
    }

const DAY_MS = 86_400_000

export const initialSubscriptionState = (): SubscriptionState => ({
  status: "created",
  trialEndsAt: null,
  trialLapsedAt: null,
  currentPeriodStart: null,
  currentPeriodEnd: null,
  cancelAtPeriodEnd: false,
  canceledAt: null,
  pastDueSince: null,
  lastEventAt: null,
})

const invalid = (
  s: SubscriptionState,
  e: SubscriptionEvent
): TransitionResult => ({
  ok: false,
  code: "INVALID_TRANSITION",
  from: s.status,
  event: e.type,
})

/**
 * Apply one event. Events older than `lastEventAt` are ignored (R18). Dead statuses (`canceled`,
 * `expired`) accept nothing: a new subscription row is created instead.
 */
export function applySubscriptionEvent(
  state: SubscriptionState,
  event: SubscriptionEvent
): TransitionResult {
  if (state.status === "canceled" || state.status === "expired")
    return invalid(state, event)
  if (state.lastEventAt && event.at < state.lastEventAt) {
    return { ok: true, state, effects: [], ignored: true, reason: "stale" }
  }
  const next = (
    patch: Partial<SubscriptionState>,
    effects: LifecycleEffect[] = []
  ): TransitionResult => ({
    ok: true,
    state: { ...state, ...patch, lastEventAt: event.at },
    effects,
  })
  const s = state.status

  switch (event.type) {
    case "trial_started":
      if (s !== "created") return invalid(state, event)
      return next({ status: "trialing", trialEndsAt: event.trialEndsAt })

    case "payment_succeeded":
      // Pays a trial, a renewal, or a past_due recovery. Starts a new period and clears the dunning clock.
      if (
        s === "created" ||
        s === "trialing" ||
        s === "active" ||
        s === "past_due"
      ) {
        const renewal = s === "active" || s === "past_due"
        return next(
          {
            status: "active",
            trialEndsAt: s === "trialing" ? null : state.trialEndsAt,
            currentPeriodStart: event.periodStart,
            currentPeriodEnd: event.periodEnd,
            pastDueSince: null,
          },
          renewal ? ["apply_pending_plan_version"] : []
        )
      }
      if (s === "canceling") return invalid(state, event)
      return invalid(state, event)

    case "payment_failed":
      if (s === "active")
        return next({ status: "past_due", pastDueSince: event.at }, [
          "notify_payment_failed",
        ])
      if (s === "past_due")
        return { ok: true, state, effects: [], ignored: true, reason: "noop" }
      return invalid(state, event)

    case "cancel_requested":
      if (s === "canceling")
        return { ok: true, state, effects: [], ignored: true, reason: "noop" }
      if (event.immediately) {
        return next({ status: "canceled", canceledAt: event.at }, [
          "downgrade_to_default_plan",
          "notify_canceled",
        ])
      }
      if (s === "active" || s === "trialing" || s === "past_due") {
        return next(
          {
            status: "canceling",
            cancelAtPeriodEnd: true,
            canceledAt: event.at,
          },
          ["notify_canceled"]
        )
      }
      // `created` has never been live: cancel is immediate.
      return next({ status: "canceled", canceledAt: event.at }, [
        "notify_canceled",
      ])

    case "resume_requested":
      if (s !== "canceling") return invalid(state, event)
      return next({
        status:
          state.trialEndsAt && state.trialEndsAt > event.at
            ? "trialing"
            : "active",
        cancelAtPeriodEnd: false,
        canceledAt: null,
      })

    case "period_ended":
      if (s === "canceling") {
        return next({ status: "canceled" }, ["downgrade_to_default_plan"])
      }
      return invalid(state, event)

    case "trial_ended":
      // A trial that ends without payment leaves the organization read only rather than on the
      // default plan: its data stays readable and writes are refused (enforcement in #1087,
      // `apps/server/src/api/access-gate.ts`).
      //
      // **This is the owner's decision, not a coordinator default.** His verified message of
      // 2026-12-08 at 13:29 EET answers "at expiry" with "2. Read only", recorded in
      // `docs/architecture/APP-TYPES-MODES-PLANS.md` §5, which also fixes what read only has to
      // mean: writes refuse and reads and export still work, so the organization can see and take
      // its data. He confirmed it again on 2026-12-18.
      //
      // An earlier version of this comment said the message could not be found in his own channel
      // and that the behaviour still needed his word. That was wrong on both counts (#1773), and a
      // comment that contradicts the decision it implements is worse than none on the one behaviour
      // where being wrong costs a customer their data.
      if (s === "trialing") {
        return next(
          { status: "canceled", canceledAt: event.at, trialLapsedAt: event.at },
          ["notify_trial_ended"]
        )
      }
      return invalid(state, event)

    case "expire":
      // Dunning gave up (past the grace window with no payment).
      if (s === "past_due")
        return next({ status: "expired" }, ["downgrade_to_default_plan"])
      return invalid(state, event)
  }
}

export interface AccessInput {
  state: SubscriptionState | null
  /** Platform admin suspended the organization (fraud, abuse). Money problems never do this. */
  orgSuspended: boolean
  /** True when the organization exceeds what the Free (default) plan allows. */
  overDefaultPlan: boolean
  now: Date
}

/** Access state from billing state (SPEC 3.2). Pure; `grace` ends `graceDays` after `pastDueSince`. */
export function deriveAccessState(
  input: AccessInput,
  policy: LifecyclePolicy
): AccessState {
  if (input.orgSuspended) return "suspended"
  const s = input.state
  if (!s) return "full"
  switch (s.status) {
    case "created":
    case "trialing":
    case "active":
      return "full"
    case "canceling":
      return s.currentPeriodEnd && input.now >= s.currentPeriodEnd
        ? input.overDefaultPlan
          ? "restricted"
          : "full"
        : "full"
    case "past_due": {
      const since = s.pastDueSince ?? s.lastEventAt ?? input.now
      const graceEnds = since.getTime() + policy.graceDays * DAY_MS
      return input.now.getTime() < graceEnds ? "grace" : "restricted"
    }
    case "canceled":
    case "expired":
      // A lapsed trial is read only whatever the organization's size (#188). Every other dead
      // subscription falls back to the default plan, so it is restricted only for what exceeds it.
      if (s.trialLapsedAt) return "restricted"
      return input.overDefaultPlan ? "restricted" : "full"
  }
}

/** When a `past_due` subscription's grace ends, for the grace-expiry job (S5-04). */
export const graceEndsAt = (
  state: SubscriptionState,
  policy: LifecyclePolicy
): Date | null =>
  state.status === "past_due" && state.pastDueSince
    ? new Date(state.pastDueSince.getTime() + policy.graceDays * DAY_MS)
    : null
