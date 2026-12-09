import { describe, expect, it, vi } from "vitest"
import { createSupplierCreditNoteService } from "./supplier-credit-note.service.js"
import type { BillLineFacts, ReturnLineFacts, SupplierCreditNoteServiceDeps } from "./supplier-credit-note.types.js"

type Share = { recoverableMinor: bigint; nonRecoverableMinor: bigint; withheldMinor: bigint }
const ORG = "org-1"
const ACTOR = "user-1"
const NOTE = "scn-1"
const RET_LINE = "rl-1"
const BILL_LINE = "bl-1"
const BILL = "bill-1"

const ret: ReturnLineFacts = {
  id: RET_LINE,
  returnId: "ret-1",
  returnNumber: "PR-1",
  returnStatus: "POSTED",
  returnDate: "2026-11-01",
  partyId: "p1",
  receiptId: "rc1",
  currency: "EGP",
  receiptLineId: "rcl1",
  itemId: "i1",
  unitId: "u1",
  baseUnitFactorSnapshot: "1",
  against: "BILLED",
  quantity: "10",
  baseQuantity: "10",
  engineCostAmount: 100000,
}
const bill: BillLineFacts = { id: BILL_LINE, billId: BILL, billNumber: "VB-1", billStatus: "POSTED", partyId: "p1", receiptLineId: "rcl1", billedBaseQty: "10", netAmount: 100000, taxRateBps: 1400, billSubtotalAmount: 100000, billWithheldAmount: 0 }

/** A DRAFT note crediting 5 of 10 units at 50000 net. */
function setup(taxReversal?: SupplierCreditNoteServiceDeps["taxReversal"]) {
  const note = { id: NOTE, status: "DRAFT", creditDate: "2026-11-26", purchaseReceiptId: "rc1", number: "SCN-000001" }
  const lines = [{ id: "ln-1", purchaseReturnLineId: RET_LINE, vendorBillLineId: BILL_LINE, quantity: "5", creditValue: 50000 }]
  const repository = {
    transaction: async (fn: any) => fn({}),
    findAggregate: async () => ({ row: note, lines }),
    findDetail: async () => null,
    lockReceipt: async () => true,
    loadReturnLines: async () => [ret],
    loadBillLines: async () => [bill],
    creditedSoFar: async () => ({ byReturnLine: new Map(), byBillLine: new Map() }),
    lockBillOutstanding: async () => new Map<string, bigint>([[BILL, 1_000_000n]]),
    setLineAmounts: async () => undefined,
    replaceAllocations: async () => undefined,
    updateHeader: vi.fn(async () => ({ ok: true, row: null })),
  } as unknown as SupplierCreditNoteServiceDeps["repository"]
  const postBusinessEvent = vi.fn(async () => ({ success: true, data: { id: "je-1" } }))
  const deps: SupplierCreditNoteServiceDeps = {
    repository,
    accounting: { postBusinessEvent, reverseJournalEntry: vi.fn() } as any,
    taxReversal,
    permissions: { check: async () => true },
    activityLog: { record: async () => undefined },
  }
  return { service: createSupplierCreditNoteService(deps), postBusinessEvent, repository }
}

describe("supplier credit note tax (T9, T10)", () => {
  it("a legacy bill line keeps the rate in basis points and posts no snapshot", async () => {
    const preview = vi.fn(async () => ({ ok: true as const, lines: new Map<string, Share>(), rows: [] as Record<string, unknown>[] }))
    const write = vi.fn()
    const { service, postBusinessEvent } = setup({ preview, write } as any)
    await service.post(ACTOR, ORG, NOTE)
    const event = (postBusinessEvent.mock.calls[0] as any[])[2]
    expect(event).toMatchObject({ event: "supplier_credit_note", goodsMinor: "50000", taxMinor: "7000", nonRecoverableTaxMinor: "0" })
    expect(write).not.toHaveBeenCalled()
  })

  it("a snapshot line credits its share, splits recoverable from non-recoverable and writes the rows with the post", async () => {
    const rows = [{ lineId: BILL_LINE, position: 0, taxMinor: 5000n }]
    const preview = vi.fn(async () => ({ ok: true as const, lines: new Map<string, Share>([["0", { recoverableMinor: 5000n, nonRecoverableMinor: 2000n, withheldMinor: 0n }]]), rows }))
    const write = vi.fn(async () => ({ ok: true as const, written: 1 }))
    const { service, postBusinessEvent, repository } = setup({ preview, write })
    const res = await service.post(ACTOR, ORG, NOTE)
    expect(res.success || (res as any).error).toBeTruthy()
    expect(preview).toHaveBeenCalledWith(ORG, [{ key: "0", originalId: BILL, lineId: BILL_LINE, originalNetMinor: 100000n, creditNetMinor: 50000n, priorCreditNetMinor: 0n, priorCreditedTaxMinor: 0n }], expect.anything())
    const event = (postBusinessEvent.mock.calls[0] as any[])[2]
    expect(event).toMatchObject({ goodsMinor: "50000", taxMinor: "5000", nonRecoverableTaxMinor: "2000" })
    expect(write).toHaveBeenCalledWith(ORG, { creditId: NOTE, taxDate: "2026-11-26", rows }, expect.anything())
    // header total is net plus all tax, the payable the bill booked
    const patch = (repository.updateHeader as any).mock.calls.at(-1)[2]
    expect(patch).toMatchObject({ status: "POSTED", subtotalAmount: 50000, taxAmount: 7000, totalAmount: 57000 })
  })

  it("rolls the posting back with its own code when the tax rows are refused", async () => {
    const preview = vi.fn(async () => ({ ok: true as const, lines: new Map<string, Share>([["0", { recoverableMinor: 5000n, nonRecoverableMinor: 0n, withheldMinor: 0n }]]), rows: [{ lineId: BILL_LINE }] }))
    const { service } = setup({ preview, write: async () => ({ ok: false as const, error: "TAX_LINE_SNAPSHOT_EXISTS" }) })
    const res = await service.post(ACTOR, ORG, NOTE)
    expect(res.success).toBe(false)
    if (!res.success) expect(res.error).toBe("SUPPLIER_CREDIT_NOTE_TAX_REJECTED")
  })

  it("#972: a snapshot line reverses its withheld share and allocates only the payable share", async () => {
    const rows = [{ lineId: BILL_LINE, position: 0, taxMinor: 7000n }, { lineId: BILL_LINE, position: 1, taxMinor: 2500n }]
    const preview = vi.fn(async () => ({ ok: true as const, lines: new Map<string, Share>([["0", { recoverableMinor: 7000n, nonRecoverableMinor: 0n, withheldMinor: 2500n }]]), rows }))
    const write = vi.fn(async () => ({ ok: true as const, written: 2 }))
    const { service, postBusinessEvent, repository } = setup({ preview, write })
    await service.post(ACTOR, ORG, NOTE)
    const event = (postBusinessEvent.mock.calls[0] as any[])[2]
    expect(event).toMatchObject({ goodsMinor: "50000", taxMinor: "7000", withheldMinor: "2500" })
    const patch = (repository.updateHeader as any).mock.calls.at(-1)[2]
    // total 57000 = allocated to bill 54500 + withheld 2500 + unapplied 0
    expect(patch).toMatchObject({ totalAmount: 57000, withheldAmount: 2500, allocatedAmount: 54500, unappliedAmount: 0 })
  })

  it("#972: a legacy bill reverses the header withheld share proportionally", async () => {
    const preview = vi.fn(async () => ({ ok: true as const, lines: new Map<string, Share>(), rows: [] as Record<string, unknown>[] }))
    const { service, postBusinessEvent } = setup({ preview, write: vi.fn() } as any)
    bill.billWithheldAmount = 5000
    try {
      await service.post(ACTOR, ORG, NOTE)
    } finally {
      bill.billWithheldAmount = 0
    }
    const event = (postBusinessEvent.mock.calls[0] as any[])[2]
    expect(event).toMatchObject({ goodsMinor: "50000", taxMinor: "7000", withheldMinor: "2500" })
  })
})
