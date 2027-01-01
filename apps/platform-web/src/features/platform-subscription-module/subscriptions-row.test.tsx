// The third state on the subscriptions screen (#1446): an organization whose entitlements exist
// with no subscription row behind them.
//
// The bug these cover: the screen joined `subscriptions`, so such an organization was not on the
// screen at all, and nothing on screen said it was missing. Now it appears with a plain marker, and
// it must not offer cancel, resume or change plan, because there is no subscription to mutate and
// the server answers SUBSCRIPTION_NOT_FOUND for its id.
import { cleanup, render, screen } from "@testing-library/react"
import { afterEach, describe, expect, it } from "vitest"

import { SubscriptionRowHeader, rowControls } from "./subscriptions-row"

const entitlementRow = {
  orgName: "Org With Entitlements",
  orgCode: "org-ent",
  planName: null,
  status: null,
  provider: null,
  source: "entitlement" as const,
}

const subscriptionRow = {
  orgName: "Org One",
  orgCode: "org-one",
  planName: "Pro",
  status: "active",
  provider: "paymob",
  source: "subscription" as const,
}

const MARKER = "entitlement only, no subscription record"

afterEach(cleanup)

describe("SubscriptionRowHeader", () => {
  it("marks an entitlement-only row and shows no plan or status for it", () => {
    render(
      <SubscriptionRowHeader
        row={entitlementRow}
        statusLabel="active"
        entitlementMarker={MARKER}
      />
    )
    expect(screen.getByText(MARKER)).toBeTruthy()
    // The status label is passed in and must not be rendered: this row has no status.
    expect(screen.queryByText("active")).toBeNull()
    expect(screen.getByText("Org With Entitlements")).toBeTruthy()
  })

  it("still shows the plan and status of a real subscription", () => {
    render(
      <SubscriptionRowHeader
        row={subscriptionRow}
        statusLabel="active"
        entitlementMarker={MARKER}
      />
    )
    expect(screen.getByText("Pro")).toBeTruthy()
    expect(screen.getByText("active")).toBeTruthy()
    expect(screen.queryByText(MARKER)).toBeNull()
  })
})

describe("rowControls", () => {
  const all = { cancel: true, resume: true, change: true }

  it("offers no action on an entitlement-only row, whatever the admin may do", () => {
    expect(rowControls(entitlementRow, all)).toEqual({
      entitlementOnly: true,
      canCancel: false,
      canResume: false,
      canChange: false,
    })
  })

  it("keeps the actions on a live subscription", () => {
    expect(rowControls(subscriptionRow, all)).toEqual({
      entitlementOnly: false,
      canCancel: true,
      canResume: false,
      canChange: true,
    })
  })
})
