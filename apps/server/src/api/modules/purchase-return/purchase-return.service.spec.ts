import { describe, expect, it } from "vitest"
import { createPurchaseReturnService, returnableBuckets } from "./purchase-return.service.js"

const ORG = "o"
const ACTOR = "a"

const q = (accepted: string, billed = "0", returnedUnbilled = "0", returnedBilled = "0") => ({ accepted, billed, returnedUnbilled, returnedBilled })

describe("returnableBuckets", () => {
  it("splits accepted into unbilled and billed buckets net of returns", () => {
    expect(returnableBuckets(q("10", "4", "2", "1"))).toEqual({ unbilled: "4", billed: "3" })
  })
  it("never goes negative", () => {
    expect(returnableBuckets(q("5", "5", "1", "0"))).toEqual({ unbilled: "0", billed: "5" })
  })
})

type Line = { id: string; purchaseReceiptLineId: string; itemId: string; locationId: string; batchId: string | null; quantity: string; baseQuantity: string; against: "UNBILLED" | "BILLED"; lineNo: number }

function build(opts: { quantities: ReturnType<typeof q>; against?: "UNBILLED" | "BILLED"; qty?: string; fifo?: boolean; uncovered?: string }) {
  const calls: string[] = []
  const header = { id: "r1", number: "PRT-000001", status: "DRAFT", purchaseReceiptId: "rc1", returnDate: "2026-11-20", currency: "EGP" } as any
  const line: Line = {
    id: "l1",
    purchaseReceiptLineId: "rl1",
    itemId: "i1",
    locationId: "loc",
    batchId: null,
    quantity: opts.qty ?? "3",
    baseQuantity: opts.qty ?? "3",
    against: opts.against ?? "UNBILLED",
    lineNo: 1,
  }
  const repo: any = {
    transaction: async (fn: any) => fn({}),
    findAggregate: async () => ({ row: header, lines: [line] }),
    findDetail: async () => ({ row: { ...header, totalCost: 0, createdAt: new Date(), updatedAt: new Date() }, lines: [] }),
    loadReceipt: async () => ({
      row: { id: "rc1", status: "POSTED", receiptDate: "2026-11-01", stockMovementId: "m0" },
      lines: [{ id: "rl1", acceptedBaseQty: opts.quantities.accepted }],
    }),
    quantities: async () => new Map([["rl1", opts.quantities]]),
    findMovementLines: async () => [{ id: "ml0", lineNo: 1 }],
    hasPostedCreditNotes: async () => false,
    isWeightedAverage: async () => !opts.fifo,
    setLineCost: async () => void calls.push("lineCost"),
    updateHeader: async (_o: string, _i: string, patch: any) => void calls.push(`header:${patch.status}:${patch.totalCost ?? ""}`),
  }
  const svc = createPurchaseReturnService({
    repository: repo,
    stockMovement: {
      post: async () => (calls.push("move"), { success: true, data: { id: "m1", lines: [{ id: "out1", lineNo: 1 }], costedOutByLineId: { out1: "300" } } }),
      reverse: async () => ({ success: true, data: {} }),
    } as any,
    costing: {
      consumeLayersOfSourceLine: async () => (calls.push("layers"), { taken: [{ value: 250 }], uncoveredQty: opts.uncovered ?? "0" }),
      restoreAllocationsOfLine: async () => 0,
    } as any,
    accounting: {
      postBusinessEvent: async (_a: string, _o: string, e: any) => (calls.push(`journal:${e.event}:${e.inventoryCostMinor}`), { success: true, data: { id: "j1" } }),
      reverseJournalEntry: async () => ({ success: true, data: {} }),
    } as any,
    permissions: { check: async () => true },
    activityLog: { record: async () => undefined },
  })
  return { svc, calls }
}

describe("purchase return post", () => {
  it("costs a WAC line from the engine and journals supplier_return_goods", async () => {
    const { svc, calls } = build({ quantities: q("10") })
    const res = await svc.post(ACTOR, ORG, "r1")
    expect(res.success).toBe(true)
    expect(calls).toContain("journal:supplier_return_goods:300")
    expect(calls).toContain("header:POSTED:300")
    expect(calls).not.toContain("layers")
  })

  it("costs a FIFO line from the receipt line's own layers only", async () => {
    const { svc, calls } = build({ quantities: q("10"), fifo: true })
    const res = await svc.post(ACTOR, ORG, "r1")
    expect(res.success).toBe(true)
    expect(calls).toContain("layers")
    expect(calls).toContain("journal:supplier_return_goods:250")
  })

  it("fails with LAYER_UNAVAILABLE when the receipt's layers do not cover the quantity", async () => {
    const { svc, calls } = build({ quantities: q("10"), fifo: true, uncovered: "1" })
    const res: any = await svc.post(ACTOR, ORG, "r1")
    expect(res.success).toBe(false)
    expect(res.error).toBe("PURCHASE_RETURN_LAYER_UNAVAILABLE")
    expect(calls.some((c) => c.startsWith("journal"))).toBe(false)
    expect(calls.some((c) => c.startsWith("header:POSTED"))).toBe(false)
  })

  it("refuses more than the bucket allows, and says partly billed when the total would fit", async () => {
    // 10 accepted, 8 billed: 2 unbilled left. Returning 3 unbilled fits only across both buckets.
    const partly: any = await build({ quantities: q("10", "8"), qty: "3" }).svc.post(ACTOR, ORG, "r1")
    expect(partly.error).toBe("PURCHASE_RETURN_LINE_PARTLY_BILLED")
    const over: any = await build({ quantities: q("10", "8", "2", "7"), qty: "3" }).svc.post(ACTOR, ORG, "r1")
    expect(over.error).toBe("PURCHASE_RETURN_EXCEEDS_RETURNABLE")
  })

  it("does not count goods already returned as unbilled when checking the unbilled bucket", async () => {
    const res: any = await build({ quantities: q("10", "0", "8"), qty: "3" }).svc.post(ACTOR, ORG, "r1")
    expect(res.error).toBe("PURCHASE_RETURN_EXCEEDS_RETURNABLE")
  })

  it("holds a return against billed goods back until the supplier credit note workflow is released", async () => {
    const { svc, calls } = build({ quantities: q("10", "8"), against: "BILLED", qty: "3" })
    const res: any = await svc.post(ACTOR, ORG, "r1")
    expect(res.success).toBe(false)
    expect(res.error).toBe("PURCHASE_RETURN_BILLED_NOT_AVAILABLE")
    expect(calls.some((c) => c.startsWith("journal"))).toBe(false)
    expect(calls.some((c) => c.startsWith("header:POSTED"))).toBe(false)
  })
})
