import { describe, expect, it } from "vitest"

import {
  formatLeaveDays,
  isWholeDays,
  parseHalfUnits,
} from "./leave-days"
import { allowedLeaveRequestActions } from "./leave-transitions"

describe("leave days are integer half-day units, never floats", () => {
  it("formats whole and half days", () => {
    expect(formatLeaveDays(4, "en")).toBe("2")
    expect(formatLeaveDays(5, "en")).toBe("2.5")
    expect(formatLeaveDays(1, "en")).toBe("0.5")
    expect(formatLeaveDays(0, "en")).toBe("0")
  })

  it("knows whole days from half days", () => {
    expect(isWholeDays(4)).toBe(true)
    expect(isWholeDays(5)).toBe(false)
  })

  it("parses adjustment input into integer half-day units", () => {
    expect(parseHalfUnits("2")).toBe(4)
    expect(parseHalfUnits("2.5")).toBe(5)
    expect(parseHalfUnits("-1.5")).toBe(-3)
    expect(parseHalfUnits("2.25")).toBeNull()
    expect(parseHalfUnits("soon")).toBeNull()
    expect(parseHalfUnits("")).toBeNull()
  })
})

describe("leave request transitions", () => {
  it("offers edit/cancel only for drafts (no delete: D-LVE-1)", () => {
    expect(allowedLeaveRequestActions("DRAFT")).toEqual({
      canSubmit: true,
      canEdit: true,
      canCancel: true,
      canApprove: false,
      canReject: false,
      canDelete: false,
    })
  })

  it("offers approve/reject/cancel only while pending", () => {
    expect(allowedLeaveRequestActions("PENDING")).toEqual({
      canSubmit: false,
      canEdit: false,
      canCancel: true,
      canApprove: true,
      canReject: true,
      canDelete: false,
    })
  })

  it("offers nothing once decided", () => {
    for (const status of ["APPROVED", "REJECTED", "CANCELLED"] as const) {
      expect(allowedLeaveRequestActions(status)).toEqual({
        canSubmit: false,
        canEdit: false,
        canCancel: false,
        canApprove: false,
        canReject: false,
        canDelete: false,
      })
    }
  })
})
