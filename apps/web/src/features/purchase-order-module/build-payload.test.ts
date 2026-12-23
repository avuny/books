import { describe, expect, it } from "vitest"
import {
  buildPurchaseOrderPayload,
  type PurchaseOrderFormValues,
} from "./build-payload"

const id = (n: number) =>
  `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`

const base = (): PurchaseOrderFormValues => ({
  partyId: id(1),
  orderDate: "2026-11-26",
  expectedDeliveryDate: "",
  paymentTermId: "",
  warehouseId: id(2),
  supplierReference: " ",
  notes: "",
  lines: [
    {
      itemId: id(3),
      locationId: id(4),
      unitId: id(5),
      orderedQty: "10",
      unitPrice: "12.50",
      discountAmount: "",
      discountRate: "",
      taxRate: "",
      expectedDeliveryDate: "",
      notes: "",
    },
    {
      itemId: "",
      locationId: "",
      unitId: "",
      orderedQty: "",
      unitPrice: "",
      discountAmount: "",
      discountRate: "",
      taxRate: "",
      expectedDeliveryDate: "",
      notes: "",
    },
  ],
})

describe("buildPurchaseOrderPayload", () => {
  it("drops blank lines, converts money and nulls empty optionals", () => {
    const r = buildPurchaseOrderPayload(base(), 2)
    expect(r.ok).toBe(true)
    if (!r.ok) return
    expect(r.data.lines).toHaveLength(1)
    expect(r.data.lines[0]).toMatchObject({
      unitPrice: "1250",
      discountAmount: "0",
      orderedQty: "10",
    })
    expect(r.data.supplierReference).toBeNull()
    expect(r.data.paymentTermId).toBeNull()
  })
  it("fails on bad money", () => {
    const v = base()
    v.lines[0]!.unitPrice = "1.234"
    expect(buildPurchaseOrderPayload(v, 2)).toEqual({
      ok: false,
      message: "invalid-money",
    })
  })
  it("fails when there are no lines", () => {
    const v = base()
    v.lines = [v.lines[1]!]
    expect(buildPurchaseOrderPayload(v, 2).ok).toBe(false)
  })
  it("converts percent rates to basis points", () => {
    const v = base()
    v.lines[0]!.discountRate = "10"
    v.lines[0]!.taxRate = "14.5"
    const r = buildPurchaseOrderPayload(v, 2)
    expect(r.ok).toBe(true)
    if (!r.ok) return
    expect(r.data.lines[0]).toMatchObject({
      discountRateBps: 1000,
      taxRateBps: 1450,
      discountAmount: "0",
    })
  })
  it("rejects bad rates and a rate plus an amount", () => {
    const v = base()
    v.lines[0]!.taxRate = "101"
    expect(buildPurchaseOrderPayload(v, 2)).toEqual({
      ok: false,
      message: "invalid-rate",
    })
    const w = base()
    w.lines[0]!.discountRate = "10"
    w.lines[0]!.discountAmount = "5"
    expect(buildPurchaseOrderPayload(w, 2)).toEqual({
      ok: false,
      message: "rate-conflict",
    })
  })
})

describe("tax code on a line (tax module M3)", () => {
  const base = {
    partyId: "11111111-1111-4111-8111-111111111111",
    orderDate: "2026-11-26",
    expectedDeliveryDate: "",
    paymentTermId: "",
    warehouseId: "",
    supplierReference: "",
    notes: "",
  }
  const line = (over: Record<string, unknown>) => ({
    itemId: "22222222-2222-4222-8222-222222222222",
    locationId: "33333333-3333-4333-8333-333333333333",
    unitId: "44444444-4444-4444-8444-444444444444",
    orderedQty: "1",
    unitPrice: "10",
    discountAmount: "0",
    discountRate: "0",
    taxRate: "0",
    expectedDeliveryDate: "",
    notes: "",
    ...over,
  })

  it("sends the code and no rate", () => {
    const r = buildPurchaseOrderPayload(
      {
        ...base,
        lines: [line({ taxCodeId: "55555555-5555-4555-8555-555555555555" })],
      } as never,
      2
    )
    expect(r.ok && r.data.lines[0]).toMatchObject({
      taxCodeId: "55555555-5555-4555-8555-555555555555",
      taxRateBps: 0,
    })
  })

  it("refuses a code together with a rate", () => {
    const r = buildPurchaseOrderPayload(
      {
        ...base,
        lines: [
          line({
            taxCodeId: "55555555-5555-4555-8555-555555555555",
            taxRate: "14",
          }),
        ],
      } as never,
      2
    )
    expect(r).toEqual({ ok: false, message: "tax-conflict" })
  })

  it("keeps the legacy rate when no code is chosen", () => {
    const r = buildPurchaseOrderPayload(
      { ...base, lines: [line({ taxRate: "14" })] } as never,
      2
    )
    expect(r.ok && r.data.lines[0]).toMatchObject({ taxRateBps: 1400 })
    expect(r.ok && "taxCodeId" in r.data.lines[0]!).toBe(false)
  })
})
