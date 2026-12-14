import { describe, expect, it } from "vitest"
import {
  applySubscriptionEvent as apply,
  deriveAccessState,
  graceEndsAt,
  initialSubscriptionState,
  type SubscriptionEvent,
  type SubscriptionState,
} from "./subscription-machine.js"

const d = (s: string) => new Date(`2026-11-${s}T00:00:00Z`)
const run = (s: SubscriptionState, e: SubscriptionEvent) => {
  const r = apply(s, e)
  if (!r.ok) throw new Error(`${r.from} + ${r.event}`)
  return r
}
const active = (): SubscriptionState => ({
  ...initialSubscriptionState(),
  status: "active",
  currentPeriodStart: d("01"),
  currentPeriodEnd: d("30"),
})

describe("subscription machine", () => {
  it("trial then payment becomes active and clears the trial", () => {
    let r = run(initialSubscriptionState(), {
      type: "trial_started",
      at: d("01"),
      trialEndsAt: d("15"),
    })
    expect(r.state.status).toBe("trialing")
    r = run(r.state, {
      type: "payment_succeeded",
      at: d("10"),
      periodStart: d("10"),
      periodEnd: d("40"),
    })
    expect(r.state.status).toBe("active")
    expect(r.state.trialEndsAt).toBeNull()
  })

  it("a trial that ends unpaid lapses read only instead of falling back to the default plan", () => {
    const t = run(initialSubscriptionState(), {
      type: "trial_started",
      at: d("01"),
      trialEndsAt: d("15"),
    }).state
    const r = run(t, { type: "trial_ended", at: d("15") })
    expect(r.state.status).toBe("canceled")
    // The marker records which ending this was: `canceled` and `expired` are shared with the
    // paths that do fall back to the default plan.
    expect(r.state.trialLapsedAt).toEqual(d("15"))
    expect(r.effects).not.toContain("downgrade_to_default_plan")
    expect(r.effects).toContain("notify_trial_ended")
  })

  it("renewal applies the pending plan version (Q20)", () => {
    const r = run(active(), {
      type: "payment_succeeded",
      at: d("30"),
      periodStart: d("30"),
      periodEnd: d("60"),
    })
    expect(r.effects).toContain("apply_pending_plan_version")
  })

  it("failed payment goes past_due, recovery returns to active", () => {
    let r = run(active(), { type: "payment_failed", at: d("30") })
    expect(r.state.status).toBe("past_due")
    expect(r.state.pastDueSince).toEqual(d("30"))
    r = run(r.state, {
      type: "payment_succeeded",
      at: d("32"),
      periodStart: d("32"),
      periodEnd: d("62"),
    })
    expect(r.state.status).toBe("active")
    expect(r.state.pastDueSince).toBeNull()
  })

  it("cancel keeps access until period end, resume undoes it", () => {
    let r = run(active(), { type: "cancel_requested", at: d("10") })
    expect(r.state.status).toBe("canceling")
    const resumed = run(r.state, { type: "resume_requested", at: d("11") })
    expect(resumed.state.status).toBe("active")
    expect(resumed.state.cancelAtPeriodEnd).toBe(false)
    r = run(r.state, { type: "period_ended", at: d("30") })
    expect(r.state.status).toBe("canceled")
    expect(r.effects).toContain("downgrade_to_default_plan")
  })

  it("dunning give-up expires a past_due subscription", () => {
    const p = run(active(), { type: "payment_failed", at: d("30") }).state
    expect(run(p, { type: "expire", at: d("45") }).state.status).toBe("expired")
  })

  it("ignores stale events and rejects events on dead subscriptions", () => {
    const p = run(active(), { type: "payment_failed", at: d("30") }).state
    const stale = apply(p, {
      type: "payment_succeeded",
      at: d("20"),
      periodStart: d("20"),
      periodEnd: d("50"),
    })
    expect(stale.ok && stale.ignored).toBe(true)
    const dead = run(active(), {
      type: "cancel_requested",
      at: d("10"),
      immediately: true,
    }).state
    expect(apply(dead, { type: "payment_failed", at: d("11") }).ok).toBe(false)
  })

  it("rejects impossible transitions", () => {
    expect(
      apply(initialSubscriptionState(), { type: "period_ended", at: d("01") })
        .ok
    ).toBe(false)
    expect(apply(active(), { type: "resume_requested", at: d("01") }).ok).toBe(
      false
    )
  })
})

describe("access state (SPEC 3.2)", () => {
  const policy = { graceDays: 7 }
  const base = { orgSuspended: false, overDefaultPlan: false }
  it("no subscription, trial and active are full", () => {
    expect(
      deriveAccessState({ ...base, state: null, now: d("01") }, policy)
    ).toBe("full")
    expect(
      deriveAccessState({ ...base, state: active(), now: d("05") }, policy)
    ).toBe("full")
  })
  it("past_due is grace inside the window, restricted after; length is policy", () => {
    const p = run(active(), { type: "payment_failed", at: d("10") }).state
    expect(deriveAccessState({ ...base, state: p, now: d("16") }, policy)).toBe(
      "grace"
    )
    expect(deriveAccessState({ ...base, state: p, now: d("17") }, policy)).toBe(
      "restricted"
    )
    expect(
      deriveAccessState({ ...base, state: p, now: d("17") }, { graceDays: 14 })
    ).toBe("grace")
    expect(graceEndsAt(p, policy)).toEqual(d("17"))
  })
  it("canceled is restricted only when over the default plan", () => {
    const c = run(active(), {
      type: "cancel_requested",
      at: d("10"),
      immediately: true,
    }).state
    expect(deriveAccessState({ ...base, state: c, now: d("11") }, policy)).toBe(
      "full"
    )
    expect(
      deriveAccessState(
        { ...base, overDefaultPlan: true, state: c, now: d("11") },
        policy
      )
    ).toBe("restricted")
  })
  it("a lapsed trial is restricted whatever the organization's size (#188)", () => {
    const lapsed = run(
      run(initialSubscriptionState(), {
        type: "trial_started",
        at: d("01"),
        trialEndsAt: d("15"),
      }).state,
      { type: "trial_ended", at: d("15") }
    ).state
    expect(
      deriveAccessState({ ...base, state: lapsed, now: d("16") }, policy)
    ).toBe("restricted")
    expect(
      deriveAccessState(
        { ...base, overDefaultPlan: true, state: lapsed, now: d("16") },
        policy
      )
    ).toBe("restricted")

    // The dunning path is untouched: an expired subscription falls back to the default plan and is
    // restricted only for what exceeds it.
    const expired = run(
      run(active(), { type: "payment_failed", at: d("10") }).state,
      { type: "expire", at: d("30") }
    ).state
    expect(expired.trialLapsedAt).toBeNull()
    expect(deriveAccessState({ ...base, state: expired, now: d("31") }, policy)).toBe(
      "full"
    )
  })
  it("only an admin suspends, and it wins", () => {
    expect(
      deriveAccessState(
        { ...base, orgSuspended: true, state: active(), now: d("01") },
        policy
      )
    ).toBe("suspended")
  })
})
