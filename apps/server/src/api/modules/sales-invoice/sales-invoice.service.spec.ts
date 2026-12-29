import { describe, expect, it, vi } from "vitest"
import { FakeTax } from "../sales-order/testing.js"
import { createSalesInvoiceService } from "./sales-invoice.service.js"
import type { InvoiceableDeliveryLine, SalesInvoiceRepository, SalesInvoiceServiceDeps } from "./sales-invoice.types.js"

const ORG = "org-1"
const ACTOR = "user-1"
const SO = "so-1"
const CUSTOMER = "11111111-1111-4111-8111-111111111111"
const DL1 = "22222222-2222-4222-8222-222222222222"

/** Order line: 10 units at 100.00 (10000 minor each), 10% discount, 14% VAT. Net after discount 90000. */
const deliveryLine = (over: Partial<InvoiceableDeliveryLine> = {}): InvoiceableDeliveryLine =>
  ({
    line: { id: DL1, itemId: "item-1", unitId: "unit-1", baseUnitFactorSnapshot: "1", quantity: "10", baseQuantity: "10" },
    delivery: { id: "dl-1", number: "DEL-000001", status: "POSTED", partyId: CUSTOMER, currency: "EGP", salesOrderId: SO },
    orderLine: {
      id: "sol-1",
      orderedQty: "10",
      orderedBaseQty: "10",
      invoicedBaseQty: "0",
      unitPrice: 10000,
      discountAmount: 10000,
      lineNetAmount: 90000,
      taxRateBps: 1400,
      documentTaxStatus: "TAX_RESOLVED",
    },
    invoicedBaseQty: "0",
    ...over,
  }) as unknown as InvoiceableDeliveryLine

function setup(opts: { allowed?: boolean; credited?: boolean; arInvoices?: any[]; statement?: any; ledger?: string; lines?: InvoiceableDeliveryLine[]; orderStatus?: string; noOrder?: boolean; paid?: boolean; payments?: any; quota?: any; tax?: FakeTax; reverseFails?: boolean } = {}) {
  const invoices = new Map<string, any>()
  /** The organization's number counter (#2145): advanced only when an invoice is issued. */
  let issued = 0
  let seq = 0
  const lines = opts.lines ?? [deliveryLine()]
  const counters: Record<string, string> = { "sol-1": "0" }
  const repository = {
    transaction: async (fn: any) => fn({}),
    nextNumber: async () => ++issued,
    insertAggregate: async (_o: string, values: any, ls: any[]) => {
      const row = { id: `inv-${++seq}`, ...values, createdAt: new Date(), updatedAt: new Date() }
      invoices.set(row.id, { row, lines: ls.map((l, i) => ({ id: `il-${i}`, salesInvoiceId: row.id, ...l })) })
      return { ok: true, row }
    },
    findAggregate: async (_o: string, id: string) => invoices.get(id) ?? null,
    findDetail: async (_o: string, id: string) => invoices.get(id) ?? null,
    list: async () => [...invoices.values()],
    updateHeader: async (_o: string, id: string, patch: any) => void Object.assign(invoices.get(id).row, patch),
    replaceLines: async (_o: string, id: string, ls: any[]) => {
      invoices.get(id).lines = ls.map((l, i) => ({ id: `il-${i}`, salesInvoiceId: id, ...l }))
      return invoices.get(id).lines.map((l: any) => ({ id: l.id, lineNo: l.lineNo }))
    },
    hasPostedPayments: async () => opts.paid ?? false,
    hasPostedCreditNotes: async () => opts.credited ?? false,
    postedInvoicesWithPaid: async () => opts.arInvoices ?? [],
    statementSource: async () => (opts.statement === undefined ? null : opts.statement),
    ledgerDebitBalance: async () => opts.ledger ?? "0",
    deleteById: async (_o: string, id: string) => void invoices.delete(id),
    loadDeliveryLines: async (_o: string, ids: string[]) => lines.filter((l) => ids.includes(l.line.id)),
    loadDeliveryForInvoicing: async () => lines,
    loadOrderForInvoicing: async () => lines.map((l) => ({ ...l, itemName: "Bolt", unitSymbol: "pc" })),
    customerName: async () => "Acme Trading",
    findOrder: async () => opts.noOrder ? null : ({ id: SO, number: "SO-000001", partyId: CUSTOMER, currency: "EGP", status: opts.orderStatus ?? "CONFIRMED" }),
  } as unknown as SalesInvoiceRepository
  const postBusinessEvent = vi.fn(async (..._a: any[]) => ({ success: true, data: { id: "je-1" } }))
  const reverseJournalEntry = vi.fn(async (..._a: any[]) => opts.reverseFails ? { success: false, error: "ACCOUNTING_PERIOD_CLOSED", msg: "closed" } : { success: true, data: { id: "je-2" } })
  const deps: SalesInvoiceServiceDeps = {
    repository,
    orders: {
      lockLines: async () => [{ id: "sol-1", invoicedBaseQty: counters["sol-1"] }] as any,
      setLineCounters: async (_o: string, lineId: string, c: any) => void (counters[lineId] = c.invoicedBaseQty),
    },
    customers: { assertActiveCustomer: async () => ({ ok: true }) },
    paymentTerms: {
      getDefault: async () => ({ id: "pt-1", name: "Net 30", method: "NET_DAYS", days: 30, isActive: true }) as any,
      get: async () => null,
    },
    accounting: { postBusinessEvent, reverseJournalEntry } as any,
    tax: opts.tax as any,
    permissions: { check: async () => opts.allowed ?? true },
    activityLog: { record: async () => undefined },
    payments: opts.payments as any,
    quota: opts.quota,
  }
  return { service: createSalesInvoiceService(deps), invoices, counters, postBusinessEvent, reverseJournalEntry }
}

describe("sales invoice service", () => {
  describe("listInvoiceableLines", () => {
    const DL2 = "33333333-3333-4333-8333-333333333333"
    const second = (over: Partial<InvoiceableDeliveryLine> = {}) =>
      deliveryLine({
        line: { id: DL2, lineNo: 1, itemId: "item-2", unitId: "unit-1", baseUnitFactorSnapshot: "1", quantity: "5", baseQuantity: "5" } as any,
        delivery: { id: "dl-2", number: "DEL-000002", status: "POSTED", partyId: CUSTOMER, currency: "EGP", salesOrderId: SO },
        ...over,
      })

    it("refuses without permission", async () => {
      const { service } = setup({ allowed: false })
      const res = await service.listInvoiceableLines(ACTOR, ORG, SO)
      expect(res.success).toBe(false)
    })

    it("fails when the order does not exist", async () => {
      const { service } = setup({ noOrder: true })
      const res = await service.listInvoiceableLines(ACTOR, ORG, SO)
      expect(res.success).toBe(false)
      if (!res.success) expect(res.error).toBe("SALES_INVOICE_SALES_ORDER_NOT_FOUND")
    })

    it("lists lines from several deliveries with names and the uninvoiced quantity", async () => {
      const { service } = setup({ lines: [deliveryLine({ invoicedBaseQty: "4" }), second()] })
      const res = await service.listInvoiceableLines(ACTOR, ORG, SO)
      expect(res.success).toBe(true)
      if (!res.success) return
      expect(res.data.salesOrderNumber).toBe("SO-000001")
      expect(res.data.currency).toBe("EGP")
      expect(res.data.lines.map((l) => [l.salesDeliveryNumber, l.deliveredQuantity, l.uninvoicedQuantity])).toEqual([
        ["DEL-000001", "10", "6"],
        ["DEL-000002", "5", "5"],
      ])
      expect(res.data.lines[0]?.itemName).toBe("Bolt")
      expect(res.data.lines[0]?.unitSymbol).toBe("pc")
    })

    it("converts an uninvoiced base quantity back with the decimal reciprocal, not a float", async () => {
      // #1379: the old helper did (1 / Number(factor)).toFixed(6), so 2 base units at a factor of 3
      // came back as 0.666666 - a float truncated to six decimals and then multiplied. unitQtyFromBase
      // divides once, exactly, and cuts the result at the document quantity scale: the same 0.666666
      // here, and 1 instead of 0.999999 when the factor divides evenly.
      const { service } = setup({
        lines: [
          deliveryLine({
            line: { ...deliveryLine().line, baseUnitFactorSnapshot: "3", quantity: "1", baseQuantity: "3" },
            invoicedBaseQty: "1",
          }),
        ],
      })
      const res = await service.listInvoiceableLines(ACTOR, ORG, SO)
      expect(res.success).toBe(true)
      if (!res.success) return
      expect(res.data.lines.map((l) => l.uninvoicedQuantity)).toEqual(["0.666666"])
    })

    it("leaves out lines that are fully invoiced", async () => {
      const { service } = setup({ lines: [deliveryLine({ invoicedBaseQty: "10" }), second()] })
      const res = await service.listInvoiceableLines(ACTOR, ORG, SO)
      expect(res.success).toBe(true)
      if (!res.success) return
      expect(res.data.lines.map((l) => l.salesDeliveryId)).toEqual(["dl-2"])
    })

    it("returns an empty list when nothing is delivered yet", async () => {
      const { service } = setup({ lines: [] })
      const res = await service.listInvoiceableLines(ACTOR, ORG, SO)
      expect(res.success).toBe(true)
      if (res.success) expect(res.data.lines).toEqual([])
    })
  })

  it("refuses without permission", async () => {
    const { service } = setup({ allowed: false })
    const res = await service.createFromDelivery(ACTOR, ORG, "dl-1", { invoiceDate: "2026-11-26" })
    expect(res.success).toBe(false)
  })

  it("consumes one invoice quota unit on create, none when skipQuota is set", async () => {
    const calls: any[] = []
    const quota = { consume: async (_tx: any, i: any) => (calls.push(i), { ok: true as const }) }
    const first = setup({ quota })
    const a = await first.service.createFromDelivery(ACTOR, ORG, "dl-1", { invoiceDate: "2026-11-26" })
    expect(a.success && calls).toEqual([{ orgId: ORG, documentId: a.success ? a.data.id : "" }])
    calls.length = 0
    const second = setup({ quota })
    await second.service.createFromDelivery(ACTOR, ORG, "dl-1", { invoiceDate: "2026-11-26" }, { skipQuota: true })
    expect(calls).toHaveLength(0)
  })

  it("refuses with SALES_INVOICE_LIMIT_REACHED when the quota is used up", async () => {
    const { service } = setup({ quota: { consume: async () => ({ ok: false as const, limit: 50, used: 50 }) } })
    const res = await service.createFromDelivery(ACTOR, ORG, "dl-1", { invoiceDate: "2026-11-26" })
    expect(res.success).toBe(false)
    if (!res.success) expect(res.error).toBe("SALES_INVOICE_LIMIT_REACHED")
  })

  it("creates a draft from a delivery at the order's price, discount and tax, due per the default term", async () => {
    const { service } = setup()
    const res = await service.createFromDelivery(ACTOR, ORG, "dl-1", { invoiceDate: "2026-11-26" })
    expect(res.success).toBe(true)
    if (!res.success) return
    // #2145: a draft carries no number; it is taken when the invoice is issued.
    expect(res.data.number).toBeNull()
    expect(res.data.customerName).toBe("Acme Trading")
    expect(res.data.subtotal).toBe("90000")
    expect(res.data.discountAmount).toBe("10000")
    expect(res.data.taxAmount).toBe("12600")
    expect(res.data.total).toBe("102600")
    expect(res.data.dueDate).toBe("2026-12-26")
    expect(res.data.lines[0]?.quantity).toBe("10")
  })

  it("pro-rates a partial invoice from the order line", async () => {
    const { service } = setup()
    const res = await service.create(ACTOR, ORG, {
      salesOrderId: SO,
      invoiceDate: "2026-11-26",
      lines: [{ salesDeliveryLineId: DL1, quantity: "4" }],
    })
    expect(res.success).toBe(true)
    if (!res.success) return
    expect(res.data.subtotal).toBe("36000")
    expect(res.data.discountAmount).toBe("4000")
  })

  it("takes the number at issue, so a deleted draft cannot hand its number to the next invoice (#2145)", async () => {
    // Today: the first draft is created as INV-000001 and the second as INV-000002, deleting the first frees
    // its number, and the next create takes max + 1 = INV-000002 again - a number that is already on the
    // second draft, and on it for good once it posts. After #2145 a draft holds no number at all and the
    // counter only moves when an invoice is issued.
    const { service } = setup()
    const first = await service.create(ACTOR, ORG, {
      salesOrderId: SO,
      invoiceDate: "2026-11-26",
      lines: [{ salesDeliveryLineId: DL1, quantity: "4" }],
    })
    if (!first.success) throw new Error(first.error)
    const second = await service.create(ACTOR, ORG, {
      salesOrderId: SO,
      invoiceDate: "2026-11-26",
      lines: [{ salesDeliveryLineId: DL1, quantity: "3" }],
    })
    if (!second.success) throw new Error(second.error)

    // A draft has no number, so nothing can be shown, quoted or printed from one before it is issued.
    expect(first.data.number).toBeNull()
    expect(second.data.number).toBeNull()

    // Deleting the first draft must not leave a number for anything to inherit.
    expect((await service.delete(ACTOR, ORG, first.data.id)).success).toBe(true)

    const issuedFirst = await service.post(ACTOR, ORG, second.data.id)
    if (!issuedFirst.success) throw new Error(issuedFirst.error)
    expect(issuedFirst.data.number).toBe("INV-000001")

    // The counter keeps moving: the next invoice issued takes the next number, not the last one back.
    const third = await service.create(ACTOR, ORG, {
      salesOrderId: SO,
      invoiceDate: "2026-11-26",
      lines: [{ salesDeliveryLineId: DL1, quantity: "1" }],
    })
    if (!third.success) throw new Error(third.error)
    expect(third.data.number).toBeNull()
    const issuedSecond = await service.post(ACTOR, ORG, third.data.id)
    if (!issuedSecond.success) throw new Error(issuedSecond.error)
    expect(issuedSecond.data.number).toBe("INV-000002")
  })

  it("says nothing to invoice when everything is already invoiced", async () => {
    const { service } = setup({ lines: [deliveryLine({ invoicedBaseQty: "10" })] })
    const res = await service.createFromDelivery(ACTOR, ORG, "dl-1", { invoiceDate: "2026-11-26" })
    expect(res.success).toBe(false)
    if (!res.success) expect(res.error).toBe("SALES_INVOICE_NOTHING_TO_INVOICE")
  })

  it("blocks invoicing more than was delivered and not yet invoiced", async () => {
    const { service } = setup({ lines: [deliveryLine({ invoicedBaseQty: "8" })] })
    const res = await service.create(ACTOR, ORG, {
      salesOrderId: SO,
      invoiceDate: "2026-11-26",
      lines: [{ salesDeliveryLineId: DL1, quantity: "5" }],
    })
    expect(res.success).toBe(false)
    if (!res.success) expect(res.error).toBe("SALES_INVOICE_EXCEEDS_UNINVOICED")
  })

  it("bills the exact final remainder when it does not divide evenly (#2066)", async () => {
    // 2 base units left at a factor of 3: the picker supplies 0.666666, which multiplies back to
    // 1.999998 and used to strand 0.000002 base units forever. The final invoice carries the whole
    // remainder in baseQuantity, so the line reaches fully invoiced; amounts pro-rate on 2.
    const { service, invoices } = setup({
      lines: [
        deliveryLine({
          line: { ...deliveryLine().line, baseUnitFactorSnapshot: "3", quantity: "1", baseQuantity: "3" },
          orderLine: { ...deliveryLine().orderLine, orderedQty: "1", orderedBaseQty: "3" },
          invoicedBaseQty: "1",
        }),
      ],
    })
    const res = await service.createFromDelivery(ACTOR, ORG, "dl-1", { invoiceDate: "2026-11-26" })
    expect(res.success).toBe(true)
    if (!res.success) return
    expect(res.data.lines[0]?.quantity).toBe("0.666666")
    expect([...invoices.values()][0].lines[0].baseQuantity).toBe("2")
    expect(res.data.subtotal).toBe("60000")
  })

  it("closes a non-dividing line exactly across two documents (#2066)", async () => {
    const line = deliveryLine({
      line: { ...deliveryLine().line, baseUnitFactorSnapshot: "3", quantity: "1", baseQuantity: "3" },
      invoicedBaseQty: "1",
    })
    const { service, invoices } = setup({ lines: [line] })
    const first = await service.create(ACTOR, ORG, {
      salesOrderId: SO,
      invoiceDate: "2026-11-26",
      lines: [{ salesDeliveryLineId: DL1, quantity: "0.333333" }],
    })
    expect(first.success).toBe(true)
    // A partial quantity bills exactly what it says: no exactness adjustment.
    expect([...invoices.values()][0].lines[0].baseQuantity).toBe("0.999999")
    ;(line as any).invoicedBaseQty = "1.999999"
    const second = await service.create(ACTOR, ORG, {
      salesOrderId: SO,
      invoiceDate: "2026-11-26",
      lines: [{ salesDeliveryLineId: DL1, quantity: "0.333333" }],
    })
    expect(second.success).toBe(true)
    // The final document carries the exact remaining base: 1 + 0.999999 + 1.000001 = 3.
    expect([...invoices.values()][1].lines[0].baseQuantity).toBe("1.000001")
  })

  it("still refuses a quantity above the truncated final remainder (#2066)", async () => {
    const { service } = setup({
      lines: [
        deliveryLine({
          line: { ...deliveryLine().line, baseUnitFactorSnapshot: "3", quantity: "1", baseQuantity: "3" },
          invoicedBaseQty: "1",
        }),
      ],
    })
    const res = await service.create(ACTOR, ORG, {
      salesOrderId: SO,
      invoiceDate: "2026-11-26",
      lines: [{ salesDeliveryLineId: DL1, quantity: "0.666667" }],
    })
    expect(res.success).toBe(false)
    if (!res.success) expect(res.error).toBe("SALES_INVOICE_EXCEEDS_UNINVOICED")
  })

  it("blocks a delivery of another order", async () => {
    const other = deliveryLine()
    ;(other.delivery as any).salesOrderId = "so-2"
    const { service } = setup({ lines: [other] })
    const res = await service.create(ACTOR, ORG, {
      salesOrderId: SO,
      invoiceDate: "2026-11-26",
      lines: [{ salesDeliveryLineId: DL1, quantity: "5" }],
    })
    expect(res.success).toBe(false)
    if (!res.success) expect(res.error).toBe("SALES_INVOICE_DELIVERY_ORDER_MISMATCH")
  })

  it("blocks an unposted delivery", async () => {
    const draft = deliveryLine()
    ;(draft.delivery as any).status = "DRAFT"
    const { service } = setup({ lines: [draft] })
    const res = await service.createFromDelivery(ACTOR, ORG, "dl-1", { invoiceDate: "2026-11-26" })
    expect(res.success).toBe(false)
    if (!res.success) expect(res.error).toBe("SALES_INVOICE_DELIVERY_NOT_POSTED")
  })

  it("blocks a cancelled order", async () => {
    const { service } = setup({ orderStatus: "CANCELLED" })
    const res = await service.createFromDelivery(ACTOR, ORG, "dl-1", { invoiceDate: "2026-11-26" })
    expect(res.success).toBe(false)
    if (!res.success) expect(res.error).toBe("SALES_INVOICE_SALES_ORDER_CANCELLED")
  })

  it("posts Dr receivable with gross revenue, discount and tax, and moves the invoiced counter", async () => {
    const { service, postBusinessEvent, counters } = setup()
    const created = await service.createFromDelivery(ACTOR, ORG, "dl-1", { invoiceDate: "2026-11-26" })
    if (!created.success) throw new Error("setup")
    const res = await service.post(ACTOR, ORG, created.data.id)
    expect(res.success).toBe(true)
    expect(postBusinessEvent).toHaveBeenCalledTimes(1)
    const event = postBusinessEvent.mock.calls[0]![2]
    expect(event).toMatchObject({
      event: "sale_revenue",
      grossRevenueMinor: "100000",
      discountMinor: "10000",
      taxMinor: "12600",
      settlement: "receivable",
    })
    expect(counters["sol-1"]).toBe("10")
    if (res.success) expect(res.data.status).toBe("POSTED")
  })

  it("cannot post twice", async () => {
    const { service } = setup()
    const created = await service.createFromDelivery(ACTOR, ORG, "dl-1", { invoiceDate: "2026-11-26" })
    if (!created.success) throw new Error("setup")
    await service.post(ACTOR, ORG, created.data.id)
    const again = await service.post(ACTOR, ORG, created.data.id)
    expect(again.success).toBe(false)
    if (!again.success) expect(again.error).toBe("SALES_INVOICE_ALREADY_POSTED")
  })

  it("reverses the journal and lowers the invoiced counter", async () => {
    const { service, reverseJournalEntry, counters } = setup()
    const created = await service.createFromDelivery(ACTOR, ORG, "dl-1", { invoiceDate: "2026-11-26" })
    if (!created.success) throw new Error("setup")
    await service.post(ACTOR, ORG, created.data.id)
    const res = await service.reverse(ACTOR, ORG, created.data.id, { reason: "wrong price" })
    expect(res.success).toBe(true)
    expect(reverseJournalEntry).toHaveBeenCalledTimes(1)
    expect(counters["sol-1"]).toBe("0")
  })

  it("refuses to reverse an invoice with posted payments", async () => {
    const { service } = setup({ paid: true })
    const created = await service.createFromDelivery(ACTOR, ORG, "dl-1", { invoiceDate: "2026-11-26" })
    if (!created.success) throw new Error("setup")
    await service.post(ACTOR, ORG, created.data.id)
    const res = await service.reverse(ACTOR, ORG, created.data.id, { reason: "x" })
    expect(res.success).toBe(false)
    if (!res.success) expect(res.error).toBe("SALES_INVOICE_HAS_PAYMENTS")
  })

  it("refuses to reverse an invoice with posted credit notes", async () => {
    const { service } = setup({ credited: true })
    const created = await service.createFromDelivery(ACTOR, ORG, "dl-1", { invoiceDate: "2026-11-26" })
    if (!created.success) throw new Error("setup")
    await service.post(ACTOR, ORG, created.data.id)
    const res = await service.reverse(ACTOR, ORG, created.data.id, { reason: "x" })
    expect(res.success).toBe(false)
    if (!res.success) expect(res.error).toBe("SALES_INVOICE_HAS_CREDIT_NOTES")
  })

  it("sales receipt invoices, posts and collects the full total in one step", async () => {
    const payments = {
      create: vi.fn(async (..._a: any[]) => ({ success: true, data: { id: "cp-1" } })),
      post: vi.fn(async (..._a: any[]) => ({ success: true, data: { id: "cp-1", status: "POSTED" } })),
      delete: vi.fn(async (..._a: any[]) => ({ success: true, data: { id: "cp-1" } })),
    }
    const { service, postBusinessEvent } = setup({ payments })
    const res = await service.receiptFromDelivery(ACTOR, ORG, "dl-1", { invoiceDate: "2026-11-26", method: "cash" })
    expect(res.success).toBe(true)
    expect(postBusinessEvent).toHaveBeenCalledTimes(1)
    const input = payments.create.mock.calls[0]?.[2]
    expect(input.allocations).toEqual([{ salesInvoiceId: expect.any(String), amountMinor: "102600" }])
    expect(input.partyId).toBe(CUSTOMER)
    expect(payments.post).toHaveBeenCalledTimes(1)
    if (res.success) expect(res.data.invoice.dueDate).toBe("2026-11-26")
  })

  it("sales receipt reverses the invoice when the payment cannot be posted", async () => {
    const payments = {
      create: vi.fn(async (..._a: any[]) => ({ success: true, data: { id: "cp-1" } })),
      post: vi.fn(async (..._a: any[]) => ({ success: false, error: "X", msg: "x" })),
      delete: vi.fn(async (..._a: any[]) => ({ success: true, data: { id: "cp-1" } })),
    }
    const { service, reverseJournalEntry } = setup({ payments })
    const res = await service.receiptFromDelivery(ACTOR, ORG, "dl-1", { invoiceDate: "2026-11-26", method: "cash" })
    expect(res.success).toBe(false)
    if (!res.success) expect(res.error).toBe("SALES_INVOICE_RECEIPT_PAYMENT_FAILED")
    expect(payments.delete).toHaveBeenCalledTimes(1)
    expect(reverseJournalEntry).toHaveBeenCalledTimes(1)
  })

  it("sales receipt surfaces a failed invoice reversal instead of claiming the invoice was reversed", async () => {
    const payments = {
      create: vi.fn(async (..._a: any[]) => ({ success: true, data: { id: "cp-1" } })),
      post: vi.fn(async (..._a: any[]) => ({ success: false, error: "X", msg: "x" })),
      delete: vi.fn(async (..._a: any[]) => ({ success: true, data: { id: "cp-1" } })),
    }
    const { service, invoices } = setup({ payments, reverseFails: true })
    const res = await service.receiptFromDelivery(ACTOR, ORG, "dl-1", { invoiceDate: "2026-11-26", method: "cash" })
    expect(res.success).toBe(false)
    if (!res.success) expect(res.error).toBe("SALES_INVOICE_POSTING_FAILED")
    expect([...invoices.values()][0].row.status).toBe("POSTED")
  })

  it("only drafts can be deleted", async () => {
    const { service } = setup()
    const created = await service.createFromDelivery(ACTOR, ORG, "dl-1", { invoiceDate: "2026-11-26" })
    if (!created.success) throw new Error("setup")
    await service.post(ACTOR, ORG, created.data.id)
    const res = await service.delete(ACTOR, ORG, created.data.id)
    expect(res.success).toBe(false)
  })

  describe("AR reports", () => {
    const inv = (id: string, due: string, total: string, paid: string) => ({ id, number: id, partyId: "11111111-1111-1111-1111-111111111111", partyName: "Acme", currency: "EGP", invoiceDate: "2026-01-01", dueDate: due, total, paid })

    it("ages what is still owed and skips paid invoices", async () => {
      const { service } = setup({ arInvoices: [inv("A", "2000-01-01", "1000", "400"), inv("B", "2000-01-01", "500", "500")] })
      const res = await service.arAging(ACTOR, ORG)
      expect(res.success).toBe(true)
      if (res.success) {
        expect(res.data.rows).toHaveLength(1)
        expect(res.data.rows[0]!.total).toBe("600")
        expect(res.data.rows[0]!.buckets.OVER_90).toBe("600")
      }
    })

    it("builds a statement with an opening balance and a running balance", async () => {
      const statement = {
        partyName: "Acme",
        currency: "EGP",
        rows: [
          { kind: "INVOICE", date: "2026-10-01", number: "INV-000001", reference: null, amount: "1000" },
          { kind: "PAYMENT", date: "2026-10-15", number: "CP-000001", reference: null, amount: "400" },
          { kind: "INVOICE", date: "2026-11-02", number: "INV-000002", reference: null, amount: "250" },
        ],
      }
      const { service } = setup({ statement })
      const res = await service.customerStatement(ACTOR, ORG, { partyId: "11111111-1111-1111-1111-111111111111", from: "2026-11-01" })
      expect(res.success).toBe(true)
      if (res.success) {
        expect(res.data.openingBalance).toBe("600")
        expect(res.data.lines.map((l) => l.balance)).toEqual(["850"])
        expect(res.data.closingBalance).toBe("850")
      }
    })

    it("fails the statement for an unknown customer", async () => {
      const { service } = setup()
      const res = await service.customerStatement(ACTOR, ORG, { partyId: "11111111-1111-1111-1111-111111111111" })
      expect(res.success).toBe(false)
    })

    it("reconciles the AR ledger with open invoices", async () => {
      const ok = setup({ arInvoices: [inv("A", "2026-12-01", "1000", "400")], ledger: "600" })
      const good = await ok.service.arReconciliation(ACTOR, ORG)
      if (good.success) expect(good.data.accountsReceivable.balanced).toBe(true)
      const bad = setup({ arInvoices: [inv("A", "2026-12-01", "1000", "400")], ledger: "700" })
      const res = await bad.service.arReconciliation(ACTOR, ORG)
      if (res.success) expect(res.data.accountsReceivable.difference).toBe("100")
    })

    it("needs read permission", async () => {
      const { service } = setup({ allowed: false })
      expect((await service.arAging(ACTOR, ORG)).success).toBe(false)
    })
  })

  describe("tax codes (tax module M1)", () => {
    const VAT = "aaaaaaaa-0000-4000-a000-000000000001"
    const WHT = "aaaaaaaa-0000-4000-a000-000000000003"
    const INC = "aaaaaaaa-0000-4000-a000-000000000002"
    const fakeTax = () => {
      const tax = new FakeTax()
      // Test fixtures only. These are not statutory figures.
      tax.codes.set(VAT, { behavior: "ADDED", bps: 1000 })
      tax.codes.set(WHT, { behavior: "WITHHELD", bps: 500 })
      tax.codes.set(INC, { behavior: "INCLUDED", bps: 1000 })
      return tax
    }
    const coded = (code: string) =>
      deliveryLine({ orderLine: { ...deliveryLine().orderLine, taxCodeId: code, taxRateBps: 0, taxAmount: 0 } as any })

    it("carries the order line's document tax status instead of recomputing it", async () => {
      // The invoice says what the order said (#1390). The order line here was written when the organization had
      // no tax configuration, so the invoice line must repeat that rather than resolve again at the invoice date.
      const unconfigured = deliveryLine({
        orderLine: { ...deliveryLine().orderLine, documentTaxStatus: "TAX_NOT_CONFIGURED" } as any,
      })
      const { service } = setup({ lines: [unconfigured] })
      const res = await service.createFromDelivery(ACTOR, ORG, "dl-1", { invoiceDate: "2026-12-02" })
      expect(res.success).toBe(true)
      if (!res.success) return
      expect(res.data.lines[0]).toMatchObject({ documentTaxStatus: "TAX_NOT_CONFIGURED" })
    })

    it("carries TAX_UNKNOWN through unchanged from an order line written before the column existed", async () => {
      // The mixed-age path: an order line backfilled to TAX_UNKNOWN, invoiced after the migration. Inheritance is
      // not classification, so the invoice repeats UNKNOWN rather than deciding one of the two outcomes for it -
      // and it must never be upgraded to TAX_NOT_CONFIGURED on the way through, which would turn a fact nobody
      // recorded into a false statement.
      const historical = deliveryLine({
        orderLine: { ...deliveryLine().orderLine, documentTaxStatus: "TAX_UNKNOWN" } as any,
      })
      const { service } = setup({ lines: [historical] })
      const res = await service.createFromDelivery(ACTOR, ORG, "dl-1", { invoiceDate: "2026-12-02" })
      expect(res.success).toBe(true)
      if (!res.success) return
      expect(res.data.lines[0]).toMatchObject({ documentTaxStatus: "TAX_UNKNOWN" })
      expect(res.data.lines[0]!.documentTaxStatus).not.toBe("TAX_NOT_CONFIGURED")
    })

    it("prices a code line at the invoice date and keeps the code on the invoice line", async () => {
      const tax = fakeTax()
      const { service } = setup({ tax, lines: [coded(VAT)] })
      const res = await service.createFromDelivery(ACTOR, ORG, "dl-1", { invoiceDate: "2026-12-02" })
      expect(res.success).toBe(true)
      if (!res.success) return
      expect(tax.calls[0].taxDate).toBe("2026-12-02")
      expect(res.data).toMatchObject({ subtotal: "90000", taxAmount: "9000", total: "99000", withheldAmount: "0", netDue: "99000", taxDate: "2026-12-02" })
      expect(res.data.lines[0]).toMatchObject({ taxCodeId: VAT, taxRateBps: 0 })
    })

    it("pro-rates the price basis of a partial invoice", async () => {
      const { service } = setup({ tax: fakeTax(), lines: [coded(VAT)] })
      const res = await service.create(ACTOR, ORG, { salesOrderId: SO, invoiceDate: "2026-11-26", lines: [{ salesDeliveryLineId: DL1, quantity: "4" }] })
      expect(res.success && res.data).toMatchObject({ subtotal: "36000", taxAmount: "3600", total: "39600" })
    })

    it("reports withholding separately: total stays gross, net due is lower", async () => {
      const { service } = setup({ tax: fakeTax(), lines: [coded(WHT)] })
      const res = await service.createFromDelivery(ACTOR, ORG, "dl-1", { invoiceDate: "2026-11-26" })
      expect(res.success && res.data).toMatchObject({ total: "90000", withheldAmount: "4500", netDue: "85500" })
    })

    it("treats an inclusive code as part of the price", async () => {
      const { service } = setup({ tax: fakeTax(), lines: [coded(INC)] })
      const res = await service.createFromDelivery(ACTOR, ORG, "dl-1", { invoiceDate: "2026-11-26" })
      expect(res.success && res.data).toMatchObject({ subtotal: "81818", taxAmount: "8182", total: "90000" })
    })

    it("posts the withheld amount in the journal event and writes the snapshot under the real line ids", async () => {
      const tax = fakeTax()
      const { service, postBusinessEvent } = setup({ tax, lines: [coded(WHT)] })
      const created = await service.createFromDelivery(ACTOR, ORG, "dl-1", { invoiceDate: "2026-11-26" })
      if (!created.success) throw new Error("create failed")
      const posted = await service.post(ACTOR, ORG, created.data.id)
      expect(posted.success).toBe(true)
      expect(postBusinessEvent.mock.calls[0]![2]).toMatchObject({ event: "sale_revenue", withheldMinor: "4500", taxMinor: "0" })
      expect(tax.written).toHaveLength(1)
      expect(tax.written[0]!.documentId).toBe(created.data.id)
      expect(tax.written[0]!.rows[0]).toMatchObject({ lineId: "il-0", taxCodeId: WHT })
    })

    it("writes no snapshot and no withholding for a legacy invoice", async () => {
      const tax = fakeTax()
      const { service, postBusinessEvent } = setup({ tax })
      const created = await service.createFromDelivery(ACTOR, ORG, "dl-1", { invoiceDate: "2026-11-26" })
      if (!created.success) throw new Error("create failed")
      await service.post(ACTOR, ORG, created.data.id)
      expect(tax.written).toHaveLength(0)
      expect(postBusinessEvent.mock.calls[0]![2]).toMatchObject({ withheldMinor: "0", taxMinor: "12600" })
    })

    it("refuses a refused tax calculation with SALES_INVOICE_TAX_REJECTED", async () => {
      const tax = fakeTax()
      tax.failWith = "TAX_RATE_NOT_EFFECTIVE"
      const { service } = setup({ tax, lines: [coded(VAT)] })
      const res = await service.createFromDelivery(ACTOR, ORG, "dl-1", { invoiceDate: "2026-11-26" })
      expect(!res.success && res.error).toBe("SALES_INVOICE_TAX_REJECTED")
    })
  })
})
