import { describe, expect, it } from "vitest"

import { endedCopyKey } from "./billing-ended"

/**
 * #1958: since #1922 the overview returns the newest dead subscription, and the page used to render
 * any non-null subscription as live — a current plan, a "paid until" date in the past and a Cancel
 * action on something already ended. This is the one test that decides which sentence an ended row
 * earns, and that a live one earns none.
 */
describe("endedCopyKey", () => {
  it("returns no sentence for a live subscription", () => {
    expect(endedCopyKey({ status: "active", trialLapsedAt: null })).toBeNull()
    expect(endedCopyKey({ status: "trialing", trialLapsedAt: null })).toBeNull()
    expect(endedCopyKey({ status: "past_due", trialLapsedAt: null })).toBeNull()
    expect(endedCopyKey({ status: "created", trialLapsedAt: null })).toBeNull()
  })

  it("says the trial ended when the dead row carries the lapse stamp", () => {
    expect(
      endedCopyKey({
        status: "canceled",
        trialLapsedAt: "2026-12-20T00:00:00.000Z",
      })
    ).toBe("billing.banner.trialEnded")
    expect(
      endedCopyKey({
        status: "expired",
        trialLapsedAt: "2026-12-20T00:00:00.000Z",
      })
    ).toBe("billing.banner.trialEnded")
  })

  it("says the plan ended for a dead row with no lapse stamp", () => {
    expect(endedCopyKey({ status: "canceled", trialLapsedAt: null })).toBe(
      "billing.banner.planEnded"
    )
    expect(endedCopyKey({ status: "expired", trialLapsedAt: null })).toBe(
      "billing.banner.planEnded"
    )
  })
})
