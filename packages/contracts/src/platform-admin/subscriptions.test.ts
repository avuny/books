// The third state on the subscriptions screen (#1446): an organization whose entitlements exist
// with no subscription row behind them. The list joins `subscriptions`, so without a row shape for
// it the organization is invisible on a screen whose job is to show who has what.
//
// These pin the two properties that make adding the field safe: a row that predates it still reads
// `subscription`, and the entitlement-only row is allowed to carry no plan, no status and no
// creation time rather than a plan it does not have.
import { describe, expect, it } from "vitest"
import { PlatformSubscriptionSchema } from "./subscriptions.js"

const subscriptionRow = {
  id: "9f1d6b1a-1f2e-4a3b-8c4d-5e6f70819201",
  orgId: "0b7c2d3e-4f50-4617-8a9b-0c1d2e3f4051",
  orgName: "Org One",
  orgCode: "org-one",
  planId: "3c4d5e6f-7081-4920-8a3b-4c5d6e7f8091",
  planCode: "pro",
  planName: "Pro",
  status: "active",
  provider: "paymob",
  trialEndsAt: null,
  currentPeriodEnd: "2027-01-24T00:00:00.000Z",
  cancelAtPeriodEnd: false,
  canceledAt: null,
  pastDueSince: null,
  createdAt: "2026-12-01T00:00:00.000Z",
}

describe("PlatformSubscriptionSchema", () => {
  it("reads a row that predates the source field as a subscription", () => {
    const parsed = PlatformSubscriptionSchema.parse(subscriptionRow)
    expect(parsed.source).toBe("subscription")
  })

  it("accepts the entitlement-only row: no plan, no status, no creation time", () => {
    const parsed = PlatformSubscriptionSchema.parse({
      ...subscriptionRow,
      id: "5d6e7f80-91a2-4b3c-9d4e-5f6071829304",
      planId: null,
      planCode: null,
      planName: null,
      status: null,
      provider: null,
      currentPeriodEnd: null,
      createdAt: null,
      source: "entitlement",
    })
    expect(parsed.source).toBe("entitlement")
    expect(parsed.planName).toBeNull()
    expect(parsed.status).toBeNull()
  })
})
