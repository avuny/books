import { describe, expect, it } from "vitest"

import { planEndedFromSubscriptions } from "./module-switch.js"

const lapsed = new Date("2026-12-01T00:00:00Z")

describe("planEndedFromSubscriptions (#1995)", () => {
  it("reads a lapsed trial as trial, not as a free plan", () => {
    expect(
      planEndedFromSubscriptions([
        { status: "expired", trialLapsedAt: lapsed },
      ])
    ).toBe("trial")
  })

  it("reads an ended paid plan as plan", () => {
    expect(
      planEndedFromSubscriptions([{ status: "canceled", trialLapsedAt: null }])
    ).toBe("plan")
  })

  it("lets a live subscription win over an older dead one", () => {
    expect(
      planEndedFromSubscriptions([
        { status: "active", trialLapsedAt: null },
        { status: "expired", trialLapsedAt: lapsed },
      ])
    ).toBeNull()
  })

  it("reads a genuinely free organization as not ended", () => {
    expect(
      planEndedFromSubscriptions([{ status: "created", trialLapsedAt: null }])
    ).toBeNull()
    expect(planEndedFromSubscriptions([])).toBeNull()
  })
})
