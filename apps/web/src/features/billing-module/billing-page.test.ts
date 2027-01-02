import { describe, expect, it } from "vitest"

import { endedCopyKey } from "./billing-ended"
import { trialLine } from "./billing-trial"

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


/**
 * #2253: Plan and billing showed the plan name but no trial status or end date, although the
 * overview returns both. Only a trialing subscription earns the trial line; other statuses keep
 * the sentences they already have.
 */
describe("trialLine", () => {
  it("names the trial and its end date for a trialing subscription", () => {
    expect(
      trialLine({
        status: "trialing",
        trialEndsAt: "2027-01-13T04:44:34.493Z",
      })
    ).toEqual({ endsAt: "2027-01-13T04:44:34.493Z" })
  })

  it("still names the trial when no end date is returned", () => {
    expect(trialLine({ status: "trialing", trialEndsAt: null })).toEqual({
      endsAt: null,
    })
  })

  it("returns no trial line for other statuses, even with a stale end date", () => {
    for (const status of [
      "active",
      "created",
      "past_due",
      "canceling",
      "canceled",
      "expired",
    ]) {
      expect(
        trialLine({ status, trialEndsAt: "2027-01-13T04:44:34.493Z" })
      ).toBeNull()
    }
  })
})
