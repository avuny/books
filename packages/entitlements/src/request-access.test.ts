import { describe, expect, it } from "vitest"

import { applySubscriptionEvent, type SubscriptionState } from "./subscription-machine.js"
import { deriveRequestAccessState } from "./request-access.js"

/**
 * The request-time derivation (#2239). Both directions matter: a lapsed trial must refuse writes
 * even when the stored snapshot has not caught up, and a subscription that is *not* restricted by
 * this rule must keep the stored answer, because a gate that guesses here refuses customers who are
 * legitimately working inside the fallback plan.
 */
const NOW = new Date("2026-12-27T10:00:00Z")
const DAY = 86_400_000

const sub = (patch: Partial<SubscriptionState> = {}): SubscriptionState => ({
  status: "trialing",
  trialEndsAt: new Date(NOW.getTime() + DAY),
  trialLapsedAt: null,
  currentPeriodStart: null,
  currentPeriodEnd: null,
  cancelAtPeriodEnd: false,
  canceledAt: null,
  pastDueSince: null,
  lastEventAt: null,
  ...patch,
})

describe("deriveRequestAccessState", () => {
  it("returns a stored restricted state untouched, with no subscription read needed", () => {
    expect(
      deriveRequestAccessState({
        stored: "restricted",
        subscription: null,
        now: NOW,
      })
    ).toBe("restricted")
  })

  it("keeps a stored suspended state over a canceled, trial-lapsed subscription (#2265)", () => {
    // The QA shape: suspended by a platform admin, subscription already dead with
    // `trialLapsedAt` set. Suspension outranks the lapse, so the refusal must stay the
    // suspended one (contact support), not collapse to the lapsed one (renew to restore).
    expect(
      deriveRequestAccessState({
        stored: "suspended",
        subscription: sub({
          status: "canceled",
          trialEndsAt: new Date(NOW.getTime() - 30 * DAY),
          trialLapsedAt: new Date(NOW.getTime() - 30 * DAY),
          canceledAt: new Date(NOW.getTime() - 30 * DAY),
        }),
        now: NOW,
      })
    ).toBe("suspended")
  })

  it("keeps a stored suspended state over a due trial (#2265)", () => {
    expect(
      deriveRequestAccessState({
        stored: "suspended",
        subscription: sub({ trialEndsAt: new Date(NOW.getTime() - DAY) }),
        now: NOW,
      })
    ).toBe("suspended")
  })

  it("restricts a trial whose end has passed while the sweep has not run", () => {
    // The state the walk saw: `trialing` with `trial_ends_at` in the past, snapshot still `full`.
    expect(
      deriveRequestAccessState({
        stored: "full",
        subscription: sub({ trialEndsAt: new Date(NOW.getTime() - DAY) }),
        now: NOW,
      })
    ).toBe("restricted")
  })

  it("leaves a trial that has not ended alone", () => {
    expect(
      deriveRequestAccessState({
        stored: "full",
        subscription: sub(),
        now: NOW,
      })
    ).toBe("full")
  })

  it("restricts a row a sweep already ended, whose snapshot is still stale", () => {
    // `trial_ended` produces exactly this: `canceled` with `trialLapsedAt` set.
    const ended = applySubscriptionEvent(
      sub({ trialEndsAt: new Date(NOW.getTime() - DAY) }),
      { type: "trial_ended", at: NOW }
    )
    expect(ended.ok).toBe(true)
    if (!ended.ok) return
    expect(
      deriveRequestAccessState({
        stored: "full",
        subscription: ended.state,
        now: NOW,
      })
    ).toBe("restricted")
  })

  it("does not restrict a canceled subscription that never lapsed a trial", () => {
    // A paid plan that was cancelled falls back to the default plan: restricted only for what
    // exceeds it, which needs `overDefaultPlan` and is not this function's call.
    expect(
      deriveRequestAccessState({
        stored: "full",
        subscription: sub({
          status: "canceled",
          trialEndsAt: null,
          canceledAt: new Date(NOW.getTime() - DAY),
        }),
        now: NOW,
      })
    ).toBe("full")
  })

  it("does not restrict an active subscription that lapsed a trial and then paid", () => {
    // `payment_succeeded` clears `trialEndsAt` but leaves `trialLapsedAt` behind, so the field alone
    // cannot decide: the status has to be dead first, as in `deriveAccessState`.
    expect(
      deriveRequestAccessState({
        stored: "full",
        subscription: sub({
          status: "active",
          trialEndsAt: null,
          trialLapsedAt: new Date(NOW.getTime() - 30 * DAY),
          currentPeriodEnd: new Date(NOW.getTime() + 30 * DAY),
        }),
        now: NOW,
      })
    ).toBe("full")
  })

  it("keeps the stored answer for an organization with no subscription at all", () => {
    expect(
      deriveRequestAccessState({ stored: "full", subscription: null, now: NOW })
    ).toBe("full")
  })

  it("keeps a stored grace state for a past_due subscription", () => {
    // Grace needs the lifecycle policy and `pastDueSince`, not this rule; the stored answer stands.
    expect(
      deriveRequestAccessState({
        stored: "grace",
        subscription: sub({ status: "past_due", trialEndsAt: null, pastDueSince: new Date(NOW.getTime() - DAY) }),
        now: NOW,
      })
    ).toBe("grace")
  })

  it("does not end a trial by a request before its date, whatever the machine would do", () => {
    // `applySubscriptionEvent` applies `trial_ended` to any `trialing` row. If this function leaned
    // on that without checking the date, every live trial would be restricted on its first write.
    const live = sub({ trialEndsAt: new Date(NOW.getTime() + 1000) })
    const machineWouldEnd = applySubscriptionEvent(live, { type: "trial_ended", at: NOW })
    expect(machineWouldEnd.ok && !machineWouldEnd.ignored).toBe(true)
    expect(
      deriveRequestAccessState({ stored: "full", subscription: live, now: NOW })
    ).toBe("full")
  })
})
