import { describe, expect, it } from "vitest"

import { buildNotePayload } from "./build-note-payload"

const src = [
  { purchaseReturnLineId: "r1", vendorBillLineId: "b1" },
  { purchaseReturnLineId: "r2", vendorBillLineId: null },
]
const head = { date: "2026-11-30", supplierReference: " CN-1 ", reason: "" }

describe("buildNotePayload", () => {
  it("converts the typed value to minor units and skips blank lines", () => {
    const r = buildNotePayload(
      head,
      src,
      { r1: { quantity: "4", creditValue: "400.50" } },
      2
    )
    expect(r).toEqual({
      ok: true,
      data: {
        creditDate: "2026-11-30",
        supplierReference: "CN-1",
        lines: [
          {
            purchaseReturnLineId: "r1",
            vendorBillLineId: "b1",
            quantity: "4",
            creditValue: "40050",
          },
        ],
      },
    })
  })
  it("refuses a line that has no bill line", () => {
    expect(
      buildNotePayload(
        head,
        src,
        { r2: { quantity: "1", creditValue: "5" } },
        2
      )
    ).toEqual({ ok: false, reason: "billLine" })
  })
  it("refuses bad quantity and value", () => {
    expect(
      buildNotePayload(
        head,
        src,
        { r1: { quantity: "0", creditValue: "5" } },
        2
      )
    ).toEqual({ ok: false, reason: "quantity" })
    expect(
      buildNotePayload(
        head,
        src,
        { r1: { quantity: "1", creditValue: "0" } },
        2
      )
    ).toEqual({ ok: false, reason: "value" })
    expect(
      buildNotePayload(
        head,
        src,
        { r1: { quantity: "1", creditValue: "x" } },
        2
      )
    ).toEqual({ ok: false, reason: "value" })
  })
  it("needs at least one line", () => {
    expect(buildNotePayload(head, src, {}, 2)).toEqual({
      ok: false,
      reason: "empty",
    })
  })
})
