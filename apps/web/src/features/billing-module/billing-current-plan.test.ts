import { describe, expect, it } from "vitest"

import { isCurrentPaidPlan } from "./billing-current-plan"

/**
 * #1924: a renewed organisation was invited to buy the plan it was already
 * on. The card for the current paid plan is marked current and offers no
 * buy buttons — but only while the plan is actually paid and running. The
 * lapsed organisation's transfer path back must stay on the same card.
 */

const PRO = "11111111-1111-4111-8111-111111111111"
const MAX = "22222222-2222-4222-8222-222222222222"

describe("isCurrentPaidPlan", () => {
  it("marks the plan an active subscription is on", () => {
    expect(isCurrentPaidPlan({ planId: PRO, status: "active" }, PRO)).toBe(true)
    expect(isCurrentPaidPlan({ planId: PRO, status: "active" }, MAX)).toBe(
      false
    )
  })

  it("marks a canceling plan current while access continues", () => {
    expect(isCurrentPaidPlan({ planId: PRO, status: "canceling" }, PRO)).toBe(
      true
    )
  })

  it("keeps the buy path for a lapsed or cancelled plan", () => {
    expect(isCurrentPaidPlan({ planId: PRO, status: "canceled" }, PRO)).toBe(
      false
    )
    expect(isCurrentPaidPlan({ planId: PRO, status: "expired" }, PRO)).toBe(
      false
    )
  })

  it("keeps the buy path for trialing, created and past_due subscriptions", () => {
    expect(isCurrentPaidPlan({ planId: PRO, status: "trialing" }, PRO)).toBe(
      false
    )
    expect(isCurrentPaidPlan({ planId: PRO, status: "created" }, PRO)).toBe(
      false
    )
    expect(isCurrentPaidPlan({ planId: PRO, status: "past_due" }, PRO)).toBe(
      false
    )
  })

  it("marks nothing current without a subscription", () => {
    expect(isCurrentPaidPlan(null, PRO)).toBe(false)
    expect(isCurrentPaidPlan(undefined, PRO)).toBe(false)
  })
})
