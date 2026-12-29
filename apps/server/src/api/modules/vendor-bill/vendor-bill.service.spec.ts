import { describe, expect, it, vi } from "vitest"
import { FakeTax } from "../tax/tax-port.testing.js"
import { createVendorBillService } from "./vendor-bill.service.js"
import type { BillableReceiptLine, VendorBillRepository, VendorBillServiceDeps } from "./vendor-bill.types.js"

const ORG = "org-1"
const ACTOR = "user-1"
const SUPPLIER = "11111111-1111-4111-8111-111111111111"
const RL1 = "22222222-2222-4222-8222-222222222222"

const receiptLine = (over: Partial<BillableReceiptLine> = {}): BillableReceiptLine =>
  ({
    line: {
      id: RL1,
      itemId: "item-1",
      unitId: "unit-1",
      baseUnitFactorSnapshot: "1",
      acceptedQty: "10",
      acceptedBaseQty: "10",
      receiptValue: 50000,
    },
    receipt: { id: "rc-1", number: "PR-000001", status: "POSTED", partyId: SUPPLIER, currency: "EGP", purchaseOrderId: "po-1" },
    taxRateBps: 1400,
    billedBaseQty: "0",
    returnedUnbilledBaseQty: "0",
    returnedBilledBaseQty: "0",
    ...over,
  }) as unknown as BillableReceiptLine

function setup(opts: { allowed?: boolean; lines?: BillableReceiptLine[]; quota?: any; tax?: FakeTax } = {}) {
  const bills = new Map<string, any>()
  const lines = opts.lines ?? [receiptLine()]
  const repository = {
    transaction: async (fn: any) => fn({}),
    maxNumberSuffix: async () => bills.size,
    insertAggregate: async (_o: string, values: any, ls: any[]) => {
      const row = { id: `bill-${bills.size + 1}`, ...values, createdAt: new Date(), updatedAt: new Date() }
      bills.set(row.id, { row, lines: ls.map((l, i) => ({ id: `bl-${i}`, vendorBillId: row.id, ...l })) })
      return { ok: true, row }
    },
    findAggregate: async (_o: string, id: string) => bills.get(id) ?? null,
    findDetail: async (_o: string, id: string) => bills.get(id) ?? null,
    list: async () => [...bills.values()],
    updateHeader: async (_o: string, id: string, patch: any) => {
      Object.assign(bills.get(id).row, patch)
      return { ok: true }
    },
    replaceLines: async (_o: string, id: string, ls: any[]) => {
      bills.get(id).lines = ls.map((l, i) => ({ id: `bl-${i}`, vendorBillId: id, ...l }))
      return bills.get(id).lines.map((l: any) => ({ id: l.id, lineNo: l.lineNo }))
    },
    hasPostedPayments: async () => (globalThis as any).__billPaid ?? false,
    hasCreditNoteAllocations: async () => false,
    deleteById: async (_o: string, id: string) => void bills.delete(id),
    loadReceiptLines: async (_o: string, ids: string[]) => lines.filter((l) => ids.includes(l.line.id)),
    loadReceiptForBilling: async () => lines,
    postedBillsWithPaid: async () => (globalThis as any).__apBills ?? [],
    statementSource: async (_o: string, partyId: string) =>
      partyId === SUPPLIER ? (globalThis as any).__statement ?? null : null,
    ledgerCreditBalance: async (_o: string, key: string) => (globalThis as any).__ledger?.[key] ?? "0",
    openReceiptValue: async () => (globalThis as any).__openReceipts ?? "0",
    unappliedCreditTotal: async () => (globalThis as any).__unapplied ?? "0",
  } as unknown as VendorBillRepository
  const postBusinessEvent = vi.fn(async () => ({ success: true, data: { id: "je-1" } }))
  const reverseJournalEntry = vi.fn(async () => ({ success: true, data: { id: "je-2" } }))
  const deps: VendorBillServiceDeps = {
    repository,
    suppliers: { assertActiveVendor: async () => ({ ok: true }) },
    paymentTerms: {
      getDefault: async () => ({ id: "pt-1", name: "Net 30", method: "NET_DAYS", days: 30, isActive: true }),
      get: async () => null,
    },
    accounting: { postBusinessEvent, reverseJournalEntry } as any,
    tax: opts.tax as any,
    permissions: { check: async () => opts.allowed ?? true },
    activityLog: { record: async () => undefined },
    quota: opts.quota,
  }
  return { service: createVendorBillService(deps), bills, postBusinessEvent, reverseJournalEntry }
}

describe("vendor bill service", () => {
  it("refuses without permission", async () => {
    const { service } = setup({ allowed: false })
    const res = await service.createFromReceipt(ACTOR, ORG, { purchaseReceiptId: "rc-1", invoiceDate: "2026-11-26" })
    expect(res.success).toBe(false)
  })

  it("consumes one bill quota unit on create", async () => {
    const calls: any[] = []
    const { service } = setup({ quota: { consume: async (_tx: any, i: any) => (calls.push(i), { ok: true as const }) } })
    const res = await service.createFromReceipt(ACTOR, ORG, { purchaseReceiptId: "rc-1", invoiceDate: "2026-11-26" })
    expect(res.success && calls).toEqual([{ orgId: ORG, documentId: res.success ? res.data.id : "" }])
  })

  it("refuses with VENDOR_BILL_LIMIT_REACHED when the quota is used up", async () => {
    const { service } = setup({ quota: { consume: async () => ({ ok: false as const, limit: 50, used: 50 }) } })
    const res = await service.createFromReceipt(ACTOR, ORG, { purchaseReceiptId: "rc-1", invoiceDate: "2026-11-26" })
    expect(res.success).toBe(false)
    if (!res.success) expect(res.error).toBe("VENDOR_BILL_LIMIT_REACHED")
  })

  it("creates a draft from a receipt at the receipt value, ordered tax and the default term's due date", async () => {
    const { service } = setup()
    const res = await service.createFromReceipt(ACTOR, ORG, { purchaseReceiptId: "rc-1", invoiceDate: "2026-11-26" })
    expect(res.success).toBe(true)
    if (!res.success) return
    expect(res.data.number).toBe("BILL-000001")
    expect(res.data.subtotal).toBe("50000")
    expect(res.data.taxAmount).toBe("7000")
    expect(res.data.total).toBe("57000")
    expect(res.data.dueDate).toBe("2026-12-26")
    expect(res.data.lines[0]?.billedQty).toBe("10")
  })

  it("bills the unbilled remainder in the line's unit with the decimal reciprocal, not a float", async () => {
    // #1379: the old helper did (1 / Number(factor)).toFixed(6), so 2 of 3 base units came back as
    // 0.666666 - a float truncated to six decimals and then multiplied. unitQtyFromBase takes the
    // divides once, exactly, and cuts the result at the document quantity scale. It truncates rather
    // than rounds up on purpose: 0.666667 would multiply back to 2.000001 and VENDOR_BILL_EXCEEDS_
    // UNBILLED would refuse the bill.
    const { service } = setup({
      lines: [
        receiptLine({
          line: { ...receiptLine().line, baseUnitFactorSnapshot: "3", acceptedQty: "1", acceptedBaseQty: "3" },
          billedBaseQty: "1",
        }),
      ],
    })
    const res = await service.createFromReceipt(ACTOR, ORG, { purchaseReceiptId: "rc-1", invoiceDate: "2026-11-26" })
    expect(res.success).toBe(true)
    if (!res.success) return
    expect(res.data.lines.map((l) => l.billedQty)).toEqual(["0.666666"])
  })

  it("bills the exact final remainder when it does not divide evenly (#2066)", async () => {
    // Same line as the reciprocal test above: 2 base units left at a factor of 3 bill as 0.666666,
    // and the bill now carries the whole remainder in billedBaseQty instead of stranding 0.000002.
    const { service, bills } = setup({
      lines: [
        receiptLine({
          line: { ...receiptLine().line, baseUnitFactorSnapshot: "3", acceptedQty: "1", acceptedBaseQty: "3" },
          billedBaseQty: "1",
        }),
      ],
    })
    const res = await service.createFromReceipt(ACTOR, ORG, { purchaseReceiptId: "rc-1", invoiceDate: "2026-11-26" })
    expect(res.success).toBe(true)
    if (!res.success) return
    expect(res.data.lines[0]?.billedQty).toBe("0.666666")
    expect([...bills.values()][0].lines[0].billedBaseQty).toBe("2")
  })

  it("applies exactness to the remainder after returned-unbilled quantities (#2066)", async () => {
    const { service, bills } = setup({
      lines: [
        receiptLine({
          line: { ...receiptLine().line, baseUnitFactorSnapshot: "3", acceptedQty: "1", acceptedBaseQty: "3" },
          returnedUnbilledBaseQty: "1",
        }),
      ],
    })
    const res = await service.create(ACTOR, ORG, {
      partyId: SUPPLIER,
      invoiceDate: "2026-11-26",
      lines: [{ purchaseReceiptLineId: RL1, billedQty: "0.666666", netAmountMinor: "33333", taxRateBps: 0 }],
    })
    expect(res.success).toBe(true)
    expect([...bills.values()][0].lines[0].billedBaseQty).toBe("2")
  })

  it("still refuses a quantity above the truncated final remainder (#2066)", async () => {
    const { service } = setup({
      lines: [
        receiptLine({
          line: { ...receiptLine().line, baseUnitFactorSnapshot: "3", acceptedQty: "1", acceptedBaseQty: "3" },
          billedBaseQty: "1",
        }),
      ],
    })
    const res = await service.create(ACTOR, ORG, {
      partyId: SUPPLIER,
      invoiceDate: "2026-11-26",
      lines: [{ purchaseReceiptLineId: RL1, billedQty: "0.666667", netAmountMinor: "33333", taxRateBps: 0 }],
    })
    expect(res.success).toBe(false)
    if (!res.success) expect(res.error).toBe("VENDOR_BILL_EXCEEDS_UNBILLED")
  })

  it("says nothing to bill when everything is already billed", async () => {
    const { service } = setup({ lines: [receiptLine({ billedBaseQty: "10" })] })
    const res = await service.createFromReceipt(ACTOR, ORG, { purchaseReceiptId: "rc-1", invoiceDate: "2026-11-26" })
    expect(res.success).toBe(false)
    if (!res.success) expect(res.error).toBe("VENDOR_BILL_NOTHING_TO_BILL")
  })

  it("blocks billing more than was received and not yet billed", async () => {
    const { service } = setup({ lines: [receiptLine({ billedBaseQty: "8" })] })
    const res = await service.create(ACTOR, ORG, {
      partyId: SUPPLIER,
      invoiceDate: "2026-11-26",
      lines: [{ purchaseReceiptLineId: RL1, billedQty: "5", netAmountMinor: "25000", taxRateBps: 0 }],
    })
    expect(res.success).toBe(false)
    if (!res.success) expect(res.error).toBe("VENDOR_BILL_EXCEEDS_UNBILLED")
  })

  it("blocks a receipt of another supplier", async () => {
    const { service } = setup()
    const res = await service.create(ACTOR, ORG, {
      partyId: "33333333-3333-4333-8333-333333333333",
      invoiceDate: "2026-11-26",
      lines: [{ purchaseReceiptLineId: RL1, billedQty: "5", netAmountMinor: "25000", taxRateBps: 0 }],
    })
    expect(res.success).toBe(false)
    if (!res.success) expect(res.error).toBe("VENDOR_BILL_RECEIPT_SUPPLIER_MISMATCH")
  })

  it("posting needs the supplier's invoice number", async () => {
    const { service, postBusinessEvent } = setup()
    const created = await service.createFromReceipt(ACTOR, ORG, { purchaseReceiptId: "rc-1", invoiceDate: "2026-11-26" })
    if (!created.success) throw new Error("setup")
    const res = await service.post(ACTOR, ORG, created.data.id)
    expect(res.success).toBe(false)
    if (!res.success) expect(res.error).toBe("VENDOR_BILL_SUPPLIER_INVOICE_REQUIRED")
    expect(postBusinessEvent).not.toHaveBeenCalled()
  })

  it("posts with GRNI at the received value, variance through the invoiced amount, and tax", async () => {
    const { service, postBusinessEvent } = setup()
    const created = await service.create(ACTOR, ORG, {
      partyId: SUPPLIER,
      supplierInvoiceNumber: "INV-77",
      invoiceDate: "2026-11-26",
      lines: [{ purchaseReceiptLineId: RL1, billedQty: "10", netAmountMinor: "52000", taxRateBps: 1400 }],
    })
    if (!created.success) throw new Error("setup")
    const res = await service.post(ACTOR, ORG, created.data.id)
    expect(res.success).toBe(true)
    expect(postBusinessEvent).toHaveBeenCalledWith(
      ACTOR,
      ORG,
      expect.objectContaining({ event: "supplier_invoice", receivedGoodsMinor: "50000", invoicedGoodsMinor: "52000", taxMinor: "7280" }),
      expect.anything()
    )
    if (res.success) {
      expect(res.data.status).toBe("POSTED")
      expect(res.data.priceVariance).toBe("2000")
    }
  })

  it("refuses to reverse a bill that has posted payments", async () => {
    const { service, reverseJournalEntry } = setup()
    const created = await service.create(ACTOR, ORG, {
      partyId: SUPPLIER,
      supplierInvoiceNumber: "INV-79",
      invoiceDate: "2026-11-26",
      lines: [{ purchaseReceiptLineId: RL1, billedQty: "10", netAmountMinor: "50000", taxRateBps: 0 }],
    })
    if (!created.success) throw new Error("setup")
    await service.post(ACTOR, ORG, created.data.id)
    ;(globalThis as any).__billPaid = true
    const res = await service.reverse(ACTOR, ORG, created.data.id, { reason: "wrong" })
    ;(globalThis as any).__billPaid = false
    expect(!res.success && res.error).toBe("VENDOR_BILL_HAS_PAYMENTS")
    expect(reverseJournalEntry).not.toHaveBeenCalled()
  })

  it("reverses a posted bill and refuses to reverse a draft", async () => {
    const { service, reverseJournalEntry } = setup()
    const created = await service.create(ACTOR, ORG, {
      partyId: SUPPLIER,
      supplierInvoiceNumber: "INV-78",
      invoiceDate: "2026-11-26",
      lines: [{ purchaseReceiptLineId: RL1, billedQty: "10", netAmountMinor: "50000", taxRateBps: 0 }],
    })
    if (!created.success) throw new Error("setup")
    const early = await service.reverse(ACTOR, ORG, created.data.id, { reason: "wrong" })
    expect(early.success).toBe(false)
    await service.post(ACTOR, ORG, created.data.id)
    const res = await service.reverse(ACTOR, ORG, created.data.id, { reason: "wrong" })
    expect(res.success).toBe(true)
    expect(reverseJournalEntry).toHaveBeenCalledTimes(1)
    if (res.success) expect(res.data.status).toBe("REVERSED")
  })
})

describe("AP reports", () => {
  const bill = (o: any) => ({ id: "b", number: "VB-1", supplierInvoiceNumber: null, partyId: SUPPLIER, partyName: "Acme", currency: "EGP", invoiceDate: "2026-01-01", dueDate: "2099-01-01", total: "1000", paid: "0", credited: "0", ...o })

  it("aging uses outstanding (total less paid) and ignores settled bills", async () => {
    ;(globalThis as any).__apBills = [bill({ paid: "400" }), bill({ id: "c", paid: "1000" })]
    const { service } = setup()
    const res = await service.apAging(ACTOR, ORG)
    expect(res.success).toBe(true)
    if (res.success) {
      expect(res.data.rows).toHaveLength(1)
      expect(res.data.rows[0]?.total).toBe("600")
      expect(res.data.rows[0]?.buckets.CURRENT).toBe("600")
    }
  })

  it("aging and reconciliation net out credit notes applied to a bill, and unapplied credit reduces what is owed", async () => {
    ;(globalThis as any).__apBills = [bill({ paid: "400", credited: "200" })]
    ;(globalThis as any).__unapplied = "50"
    ;(globalThis as any).__ledger = { ACCOUNTS_PAYABLE: "350", GOODS_RECEIVED_NOT_INVOICED: "0" }
    ;(globalThis as any).__openReceipts = "0"
    const { service } = setup()
    const aging = await service.apAging(ACTOR, ORG)
    if (aging.success) expect(aging.data.rows[0]?.total).toBe("400")
    const rec = await service.apReconciliation(ACTOR, ORG)
    expect(rec.success).toBe(true)
    if (rec.success) expect(rec.data.accountsPayable).toMatchObject({ subledger: "350", balanced: true })
    ;(globalThis as any).__unapplied = "0"
  })

  it("statement carries an opening balance from before the period", async () => {
    ;(globalThis as any).__statement = {
      partyName: "Acme",
      currency: "EGP",
      rows: [
        { kind: "BILL", date: "2026-10-01", number: "VB-1", reference: "A", amount: "1000" },
        { kind: "PAYMENT", date: "2026-10-20", number: "VP-1", reference: null, amount: "300" },
        { kind: "BILL", date: "2026-11-05", number: "VB-2", reference: "B", amount: "500" },
        { kind: "BILL", date: "2026-12-05", number: "VB-3", reference: "C", amount: "900" },
      ],
    }
    const { service } = setup()
    const res = await service.supplierStatement(ACTOR, ORG, { partyId: SUPPLIER, from: "2026-11-01", to: "2026-11-30" })
    expect(res.success).toBe(true)
    if (res.success) {
      expect(res.data.openingBalance).toBe("700")
      expect(res.data.lines.map((l) => l.number)).toEqual(["VB-2"])
      expect(res.data.closingBalance).toBe("1200")
    }
  })

  it("statement for an unknown supplier fails", async () => {
    const { service } = setup()
    const res = await service.supplierStatement(ACTOR, ORG, { partyId: "99999999-9999-4999-8999-999999999999" })
    expect(res.success).toBe(false)
  })

  it("reconciliation flags a ledger that differs from the subledger", async () => {
    ;(globalThis as any).__apBills = [bill({ paid: "400" })]
    ;(globalThis as any).__ledger = { ACCOUNTS_PAYABLE: "600", GOODS_RECEIVED_NOT_INVOICED: "250" }
    ;(globalThis as any).__openReceipts = "100"
    const { service } = setup()
    const res = await service.apReconciliation(ACTOR, ORG)
    expect(res.success).toBe(true)
    if (res.success) {
      expect(res.data.accountsPayable.balanced).toBe(true)
      expect(res.data.goodsReceivedNotInvoiced).toMatchObject({ difference: "150", balanced: false })
    }
  })

  it("reports need read permission", async () => {
    const { service } = setup({ allowed: false })
    expect((await service.apAging(ACTOR, ORG)).success).toBe(false)
    expect((await service.apReconciliation(ACTOR, ORG)).success).toBe(false)
  })
})

describe("vendor bill tax codes (tax module M3)", () => {
  // Test fixtures only. These are not statutory figures.
  const VAT = "aaaaaaaa-0000-4000-a000-000000000001"
  const NONREC = "aaaaaaaa-0000-4000-a000-000000000002"
  const WHT = "aaaaaaaa-0000-4000-a000-000000000003"
  const INC = "aaaaaaaa-0000-4000-a000-000000000004"
  const fakeTax = () => {
    const tax = new FakeTax()
    tax.codes.set(VAT, { behavior: "ADDED", bps: 1000 })
    tax.codes.set(NONREC, { behavior: "ADDED", bps: 1000, recoverable: false })
    tax.codes.set(WHT, { behavior: "WITHHELD", bps: 500 })
    tax.codes.set(INC, { behavior: "INCLUDED", bps: 1000 })
    return tax
  }
  const bill = (taxCodeId: string, net = "50000", extra: Record<string, unknown> = {}) => ({
    partyId: SUPPLIER,
    supplierInvoiceNumber: "INV-9",
    invoiceDate: "2026-11-26",
    lines: [{ purchaseReceiptLineId: RL1, billedQty: "10", netAmountMinor: net, taxRateBps: 0, taxCodeId, ...extra }],
  })

  it("prices a coded line through the tax port at the bill date and defaults the code from the order line", async () => {
    const tax = fakeTax()
    const { service } = setup({ tax, lines: [receiptLine({ taxCodeId: VAT, taxRateBps: 0 })] })
    const res = await service.createFromReceipt(ACTOR, ORG, { purchaseReceiptId: "rc-1", invoiceDate: "2026-11-26" })
    expect(res.success && res.data).toMatchObject({ subtotal: "50000", taxAmount: "5000", total: "55000", withheldAmount: "0", netDue: "55000", taxDate: "2026-11-26" })
    expect(tax.calls[0]).toMatchObject({ taxDate: "2026-11-26", direction: "PURCHASES" })
  })

  it("refuses a line with both a code and a legacy rate, and a code without the tax module", async () => {
    const { service } = setup({ tax: fakeTax(), lines: [receiptLine()] })
    const a = await service.create(ACTOR, ORG, bill(VAT, "50000", { taxRateBps: 1400 }))
    expect(!a.success && a.error).toBe("VENDOR_BILL_TAX_CONFLICT")
    const b = await setup({ lines: [receiptLine()] }).service.create(ACTOR, ORG, bill(VAT))
    expect(!b.success && b.error).toBe("VENDOR_BILL_TAX_REJECTED")
  })

  it("maps a tax refusal to VENDOR_BILL_TAX_REJECTED", async () => {
    const tax = fakeTax()
    tax.failWith = "TAX_CODE_INACTIVE"
    const { service } = setup({ tax })
    const res = await service.create(ACTOR, ORG, bill(VAT))
    expect(!res.success && res.error).toBe("VENDOR_BILL_TAX_REJECTED")
  })

  it("posts recoverable tax to input tax and writes the snapshot with the real line ids", async () => {
    const tax = fakeTax()
    const { service, postBusinessEvent } = setup({ tax })
    const created = await service.create(ACTOR, ORG, bill(VAT))
    if (!created.success) throw new Error("setup")
    const res = await service.post(ACTOR, ORG, created.data.id)
    expect(res.success).toBe(true)
    expect(postBusinessEvent).toHaveBeenCalledWith(
      ACTOR, ORG,
      expect.objectContaining({ event: "supplier_invoice", receivedGoodsMinor: "50000", invoicedGoodsMinor: "50000", taxMinor: "5000", nonRecoverableTaxMinor: "0", withheldMinor: "0" }),
      expect.anything()
    )
    expect(tax.written).toHaveLength(1)
    expect(tax.written[0]!.documentId).toBe(created.data.id)
    expect(tax.written[0]!.rows[0]).toMatchObject({ lineId: "bl-0", taxCodeId: VAT })
  })

  it("sends non-recoverable tax to expense, not to input tax", async () => {
    const { service, postBusinessEvent } = setup({ tax: fakeTax() })
    const created = await service.create(ACTOR, ORG, bill(NONREC))
    if (!created.success) throw new Error("setup")
    await service.post(ACTOR, ORG, created.data.id)
    expect(postBusinessEvent).toHaveBeenCalledWith(ACTOR, ORG, expect.objectContaining({ taxMinor: "0", nonRecoverableTaxMinor: "5000" }), expect.anything())
  })

  it("keeps withholding in the total, out of what is due, and posts it separately", async () => {
    const { service, postBusinessEvent } = setup({ tax: fakeTax() })
    const created = await service.create(ACTOR, ORG, bill(WHT))
    if (!created.success) throw new Error("setup")
    expect(created.data).toMatchObject({ total: "50000", withheldAmount: "2500", netDue: "47500" })
    await service.post(ACTOR, ORG, created.data.id)
    expect(postBusinessEvent).toHaveBeenCalledWith(ACTOR, ORG, expect.objectContaining({ withheldMinor: "2500" }), expect.anything())
  })

  it("re-prices an inclusive line from the typed amount at posting, not from the derived net", async () => {
    const tax = fakeTax()
    const { service } = setup({ tax })
    const created = await service.create(ACTOR, ORG, bill(INC, "55000"))
    if (!created.success) throw new Error("setup")
    expect(created.data).toMatchObject({ subtotal: "50000", taxAmount: "5000", total: "55000" })
    const res = await service.post(ACTOR, ORG, created.data.id)
    expect(res.success && res.data).toMatchObject({ subtotal: "50000", taxAmount: "5000", total: "55000" })
  })

  it("writes no snapshot for a legacy bill", async () => {
    const tax = fakeTax()
    const { service } = setup({ tax })
    const created = await service.create(ACTOR, ORG, { ...bill(VAT), lines: [{ purchaseReceiptLineId: RL1, billedQty: "10", netAmountMinor: "50000", taxRateBps: 1400 }] })
    if (!created.success) throw new Error("setup")
    await service.post(ACTOR, ORG, created.data.id)
    expect(tax.written).toHaveLength(0)
  })
})
