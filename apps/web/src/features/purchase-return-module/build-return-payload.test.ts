import { describe, expect, it } from "vitest"

import { buildReturnPayload } from "./build-return-payload"

const lines = [
  { id: "l1", locationId: "loc1" },
  { id: "l2", locationId: "loc2" },
]

describe("buildReturnPayload", () => {
  it("skips blank lines and carries the receipt line location and the bucket", () => {
    const r = buildReturnPayload(
      { date: "2026-11-30", reason: " damaged " },
      lines,
      {
        l1: { quantity: "2", against: "BILLED" },
        l2: { quantity: "", against: "UNBILLED" },
      }
    )
    expect(r).toEqual({
      ok: true,
      data: {
        returnDate: "2026-11-30",
        reason: "damaged",
        lines: [
          {
            purchaseReceiptLineId: "l1",
            locationId: "loc1",
            quantity: "2",
            against: "BILLED",
          },
        ],
      },
    })
  })
  it("rejects zero, negative and non-numeric quantities", () => {
    for (const q of ["0", "-1", "abc", "1,5"]) {
      expect(
        buildReturnPayload({ date: "d", reason: "" }, lines, {
          l1: { quantity: q, against: "UNBILLED" },
        })
      ).toEqual({ ok: false, reason: "quantity" })
    }
  })
  it("needs at least one line", () => {
    expect(buildReturnPayload({ date: "d", reason: "" }, lines, {})).toEqual({
      ok: false,
      reason: "empty",
    })
  })
  it("never sends a cost", () => {
    const r = buildReturnPayload({ date: "d", reason: "" }, lines, {
      l1: { quantity: "1", against: "UNBILLED" },
    })
    expect(JSON.stringify(r)).not.toMatch(/cost/i)
  })
})
