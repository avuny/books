import { describe, expect, it } from "vitest"
import { auditDetail } from "./platform-organization.timeline.js"

/** A4-01b: the muted detail line under a timeline entry, built from an audit row's `after`. */
describe("timeline audit detail", () => {
  it("summarises an override grant with its key, value and reason", () => {
    expect(
      auditDetail({ key: "module.sales", value: false, reason: "pilot" })
    ).toBe("module.sales, = false, pilot")
  })

  it("summarises a trial extension and a plan assignment", () => {
    expect(auditDetail({ days: 7, reason: "support" })).toBe("+7 days, support")
    expect(auditDetail({ planId: "p1", reason: "upgrade" })).toBe("upgrade")
  })

  it("returns nothing when the audit row carries nothing to show", () => {
    expect(auditDetail(null)).toBeNull()
    expect(auditDetail({})).toBeNull()
  })
})
