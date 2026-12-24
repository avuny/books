import { describe, expect, it } from "vitest"

import { refusalFigures } from "./refusal-figures"
import type { PurchaseReturnRefusal } from "./types"

const refusal = (
  patch: Partial<PurchaseReturnRefusal> = {}
): PurchaseReturnRefusal => ({
  purchaseReceiptLineId: "6f1d1f4e-0000-4000-8000-000000000000",
  against: "UNBILLED",
  requestedBaseQty: "4.000000",
  billedRemainingBaseQty: "0.000000",
  unbilledRemainingBaseQty: "3.000000",
  ...patch,
})

describe("refusalFigures (#1652)", () => {
  it("shows the bucket the line was against when the quantity genuinely exceeds it", () => {
    expect(
      refusalFigures(refusal(), "PURCHASE_RETURN_EXCEEDS_RETURNABLE")
    ).toEqual({ kind: "against", remaining: "3.000000" })
  })

  it("shows the billed bucket when the line was against billed goods", () => {
    const r = refusal({
      against: "BILLED",
      billedRemainingBaseQty: "2.000000",
      unbilledRemainingBaseQty: "0.000000",
    })
    expect(refusalFigures(r, "PURCHASE_RETURN_EXCEEDS_RETURNABLE")).toEqual({
      kind: "against",
      remaining: "2.000000",
    })
  })

  it("names the unbilled quantity when nothing billed is posted", () => {
    const r = refusal({ against: "BILLED" })
    expect(refusalFigures(r, "PURCHASE_RETURN_BILLED_NOT_POSTED")).toEqual({
      kind: "unbilledOnly",
      unbilled: "3.000000",
    })
  })

  it("names both figures when the line is partly billed", () => {
    const r = refusal({
      billedRemainingBaseQty: "6.000000",
      unbilledRemainingBaseQty: "4.000000",
    })
    expect(refusalFigures(r, "PURCHASE_RETURN_LINE_PARTLY_BILLED")).toEqual({
      kind: "both",
      billed: "6.000000",
      unbilled: "4.000000",
    })
  })
})
