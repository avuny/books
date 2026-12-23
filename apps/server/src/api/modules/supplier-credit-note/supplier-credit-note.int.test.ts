import { afterEach, beforeAll, describe, expect, it, vi } from "vitest"
import { and, eq, isNull } from "drizzle-orm"
import {
  accounts,
  inventoryItems,
  items,
  journalEntryLines,
  purchaseReceipts,
  purchaseReturnLines,
  purchaseReturns,
  supplierCreditNoteAllocations,
  supplierCreditNoteLines,
  supplierCreditNotes,
  taxCodes,
  taxLines,
  units,
  vendorBills,
  warehouseLocations,
} from "@avuny/db"
import {
  createSupplierCreditNoteRepository,
  pendingSupplierCreditSelect,
  supplierCreditNoteAllocationSelect,
  supplierCreditNoteDetailLineSelect,
  supplierCreditNoteHeadSelect,
} from "./supplier-credit-note.repository.js"
import { createTestApp, createUserWithOrganization, expectOk, type TestApp } from "../../test-support/index.js"

/**
 * Supplier credit note on a real database (credit note spec, owner decisions Q1 to Q4): GRNI clearing, AP allocation to
 * the original bill, unapplied credit, the cumulative limits, the reverse guards and atomic rollback. The rollback and concurrency tests need real
 * transactions, so they run only when LOCAL_NEON_WS_PORT points at the wsproxy service (CI sets it).
 */
const realTx = Boolean(process.env.LOCAL_NEON_WS_PORT)

describe("supplier credit note (integration)", { timeout: 120_000 }, () => {
  let t: TestApp
  let db: typeof import("../../db.js").db
  let returns: typeof import("../purchase-return/index.js").purchaseReturnService
  let notes: typeof import("./index.js").supplierCreditNoteService
  let receipts: typeof import("../purchase-receipt/index.js").purchaseReceiptService
  let accounting: ReturnType<typeof import("../accounting/index.js").getAccountingService>
  let seedDefaults: typeof import("../warehouse/warehouse.defaults.js").seedInventoryDefaults

  beforeAll(async () => {
    t = await createTestApp()
    db = (await import("../../db.js")).db
    returns = (await import("../purchase-return/index.js")).purchaseReturnService
    notes = (await import("./index.js")).supplierCreditNoteService
    receipts = (await import("../purchase-receipt/index.js")).purchaseReceiptService
    accounting = (await import("../accounting/index.js")).getAccountingService()
    seedDefaults = (await import("../warehouse/warehouse.defaults.js")).seedInventoryDefaults
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  /** An organization with one item, one supplier and a posted receipt of 10 units for 1000 minor units. */
  async function arrange(method: "fifo" | "weighted_average") {
    const { owner, org } = await createUserWithOrganization(t.app)
    await db.transaction((tx) => seedDefaults(tx, org.id))
    await db.transaction(async (tx) => {
      const chart = await accounting.initializeChartOfAccounts(org.id, tx)
      if (!chart.success) throw new Error(`chart failed: ${chart.error}`)
    })
    const [bin] = await db
      .select({ id: warehouseLocations.id, warehouseId: warehouseLocations.warehouseId })
      .from(warehouseLocations)
      .where(and(eq(warehouseLocations.orgId, org.id), eq(warehouseLocations.isStockable, true), isNull(warehouseLocations.systemRole)))
      .limit(1)
    const [unit] = await db.select({ id: units.id }).from(units).where(isNull(units.orgId)).limit(1)
    const category = expectOk(
      await owner.api.post<{ id: string }>(`/itemCategory/organizations/${org.id}/item-categories`, { json: { name: "Cement" } }),
      201
    )
    const item = expectOk(
      await owner.api.post<{ id: string }>(`/item/organizations/${org.id}/items`, {
        json: {
          name: "Royal Cement",
          categoryId: category.id,
          baseUnitId: unit!.id,
          canAssembled: false,
          isReturnable: true,
          isInventoryTracked: true,
          isExpiryTracked: false,
          inventoryValuationMethod: "fifo",
          allowNegativeStock: false,
        },
      }),
      201
    )
    await db.update(items).set({ inventoryValuationMethod: method, isBatchTracked: false }).where(eq(items.id, item.id))
    const party = expectOk(
      await owner.api.post<{ id: string }>(`/party/organizations/${org.id}/parties`, {
        json: { roles: ["VENDOR"], partyType: "ORGANIZATION", displayName: "Supplier Co" },
      }),
      201
    )
    const order = expectOk(
      await owner.api.post<{ id: string; lines: { id: string }[] }>(`/purchaseOrder/organizations/${org.id}/purchase-orders`, {
        json: {
          partyId: party.id,
          orderDate: "2026-11-01",
          warehouseId: bin!.warehouseId,
          lines: [{ itemId: item.id, locationId: bin!.id, unitId: unit!.id, orderedQty: "10", unitPrice: "100" }],
        },
      }),
      201
    )
    expectOk(await owner.api.post(`/purchaseOrder/organizations/${org.id}/purchase-orders/${order.id}/confirm`), 200)
    const draft = expectOk(
      await owner.api.post<{ id: string; lines: { id: string }[] }>(
        `/purchaseReceipt/organizations/${org.id}/purchase-orders/${order.id}/receipts`,
        {
          json: {
            receiptDate: "2026-11-05",
            lines: [
              { purchaseOrderLineId: order.lines[0]!.id, unitId: unit!.id, locationId: bin!.id, receivedQty: "10", acceptedQty: "10", isDirect: true },
            ],
          },
        }
      ),
      201
    )
    const posted = await receipts.post(owner.id, org.id, draft.id)
    if (!posted.success) throw new Error(`receipt post failed: ${JSON.stringify(posted)}`)

    const receiptLineId = draft.lines[0]!.id
    const onHand = async () => {
      const [r] = await db
        .select({ qty: inventoryItems.onHandQty })
        .from(inventoryItems)
        .where(and(eq(inventoryItems.orgId, org.id), eq(inventoryItems.itemId, item.id)))
      return Number(r?.qty ?? 0)
    }
    const journalLines = async () => (await db.select().from(journalEntryLines).where(eq(journalEntryLines.orgId, org.id))).length
    const draftReturn = async (quantity: string, against: "UNBILLED" | "BILLED" = "UNBILLED") => {
      const created = await returns.createForReceipt(owner.id, org.id, draft.id, {
        returnDate: "2026-11-10",
        reason: "Damaged",
        lines: [{ purchaseReceiptLineId: receiptLineId, locationId: bin!.id, quantity, against }],
      })
      if (!created.success) throw new Error(`create failed: ${JSON.stringify(created)}`)
      return created.data.id
    }
    const grni = async () => {
      const rows = await db
        .select({ debit: journalEntryLines.debit, credit: journalEntryLines.credit })
        .from(journalEntryLines)
        .innerJoin(accounts, eq(accounts.id, journalEntryLines.accountId))
        .where(and(eq(journalEntryLines.orgId, org.id), eq(accounts.systemKey, "GOODS_RECEIVED_NOT_INVOICED")))
      return rows.reduce((n, r) => n + Number(r.credit) - Number(r.debit), 0)
    }
    // A posted bill for the whole receipt (1000 net, no tax), then a posted return of `qty` billed units.
    const billAll = async () => {
      const bill = expectOk(
        await owner.api.post<{ id: string; lines: { id: string }[] }>(`/vendorBill/organizations/${org.id}/vendor-bills/from-receipt`, {
          json: { purchaseReceiptId: draft.id, invoiceDate: "2026-11-12", supplierInvoiceNumber: "INV-1" },
        }),
        201
      )
      expectOk(await owner.api.post(`/vendorBill/organizations/${org.id}/vendor-bills/${bill.id}/post`), 200)
      // Posting replaces the draft lines, so read the posted line ids back.
      const posted = expectOk(await owner.api.get<{ lines: { id: string }[] }>(`/vendorBill/organizations/${org.id}/vendor-bills/${bill.id}`), 200)
      return { billId: bill.id, billLineId: posted.lines[0]!.id }
    }
    const postedBilledReturn = async (quantity: string) => {
      const id = await draftReturn(quantity, "BILLED")
      const posted = await returns.post(owner.id, org.id, id)
      if (!posted.success) throw new Error(`return post failed: ${JSON.stringify(posted)}`)
      return { returnId: id, returnLineId: posted.data.lines[0]!.id }
    }
    const draftNote = async (returnLineId: string, billLineId: string, quantity: string, creditValue: string, ref?: string) => {
      const created = await notes.create(owner.id, org.id, {
        creditDate: "2026-11-15",
        supplierReference: ref ?? null,
        lines: [{ purchaseReturnLineId: returnLineId, vendorBillLineId: billLineId, quantity, creditValue }],
      })
      if (!created.success) throw new Error(`note create failed: ${JSON.stringify(created)}`)
      return created.data.id
    }
    return { owner, org, grni, billAll, postedBilledReturn, draftNote, receiptId: draft.id, receiptLineId, onHand, journalLines, draftReturn, binId: bin!.id }
  }

  it("posts a credit note: GRNI nets to zero, AP drops, and the credit is applied to the original bill", async () => {
    const a = await arrange("fifo")
    const bill = await a.billAll()
    const ret = await a.postedBilledReturn("4")
    expect(await a.grni()).toBe(-400) // debit left by the return, awaiting the supplier credit
    const id = await a.draftNote(ret.returnLineId, bill.billLineId, "4", "400", "CN-1")
    const posted = await notes.post(a.owner.id, a.org.id, id)
    expect(posted.success, JSON.stringify(posted)).toBe(true)
    if (!posted.success) return
    expect(posted.data).toMatchObject({ status: "POSTED", subtotalAmount: "400", taxAmount: "0", totalAmount: "400", engineCostAmount: "400", allocatedAmount: "400", unappliedAmount: "0" })
    expect(posted.data.allocations).toEqual([expect.objectContaining({ vendorBillId: bill.billId, allocatedAmount: "400" })])
    expect(await a.grni()).toBe(0)
  })

  it("#964: three posted partial credits of one taxed bill line sum to the original tax, never over", async () => {
    const a = await arrange("fifo")
    const bill = await a.billAll()
    // The arranged bill carries no tax snapshot; give its line one directly (net 1000, tax 140 at a
    // test rate), so the credits price through the snapshot path, repository prior sums included.
    const [code] = await db
      .insert(taxCodes)
      .values({ orgId: a.org.id, code: "TEST_PURCHASE_TAX", nameEn: "Test purchase tax", nameAr: "Test purchase tax", kind: "OTHER", direction: "PURCHASES", behavior: "ADDED" })
      .returning()
    await db.insert(taxLines).values({
      orgId: a.org.id,
      documentType: "VENDOR_BILL",
      documentId: bill.billId,
      lineId: bill.billLineId,
      position: 0,
      taxCodeId: code!.id,
      rateBps: 1400,
      behavior: "ADDED",
      baseMinor: 1000n,
      taxMinor: 140n,
      recoverable: true,
      taxDate: "2026-11-12",
    })
    const ret = await a.postedBilledReturn("10")
    const taxes: string[] = []
    for (const [quantity, creditValue] of [["0.33", "33"], ["0.33", "33"], ["0.34", "34"]] as const) {
      const posted = await notes.post(a.owner.id, a.org.id, await a.draftNote(ret.returnLineId, bill.billLineId, quantity, creditValue))
      expect(posted.success, JSON.stringify(posted)).toBe(true)
      if (!posted.success) return
      taxes.push(posted.data.taxAmount)
    }
    // Cumulative-difference rounding: 5+4+5. Independent rounding would take 5+5+5.
    expect(taxes).toEqual(["5", "4", "5"])
    const rows = await db
      .select({ taxMinor: taxLines.taxMinor })
      .from(taxLines)
      .where(and(eq(taxLines.orgId, a.org.id), eq(taxLines.documentType, "SUPPLIER_CREDIT_NOTE")))
    expect(rows.map((r) => r.taxMinor).sort()).toEqual([4n, 5n, 5n])
    expect(rows.reduce((n, r) => n + r.taxMinor, 0n)).toBe(14n)
  })

  it("an already paid bill leaves the credit as unapplied supplier credit", async () => {
    const a = await arrange("fifo")
    const bill = await a.billAll()
    const { vendorBills, vendorPaymentAllocations, vendorPayments } = await import("@avuny/db")
    const [b] = await db.select().from(vendorBills).where(eq(vendorBills.id, bill.billId))
    const [pay] = await db
      .insert(vendorPayments)
      .values({ orgId: a.org.id, number: "VP-000001", partyId: b!.partyId, paymentDate: "2026-11-13", method: "cash", status: "POSTED", currency: b!.currency, amount: 1000 } as never)
      .returning()
    await db.insert(vendorPaymentAllocations).values({ orgId: a.org.id, vendorPaymentId: pay!.id, vendorBillId: bill.billId, allocatedAmount: 1000 })
    const ret = await a.postedBilledReturn("4")
    const id = await a.draftNote(ret.returnLineId, bill.billLineId, "4", "400")
    const posted = await notes.post(a.owner.id, a.org.id, id)
    expect(posted.success, JSON.stringify(posted)).toBe(true)
    if (!posted.success) return
    expect(posted.data).toMatchObject({ allocatedAmount: "0", refundedAmount: "0", unappliedAmount: "400" })
    expect(posted.data.allocations).toEqual([])
  })

  it("#968: unapplied supplier credit can be applied to another bill or refunded, never beyond the unapplied amount", async () => {
    const a = await arrange("fifo")
    const bill = await a.billAll()
    const { vendorBills, vendorPaymentAllocations, vendorPayments } = await import("@avuny/db")
    const [b] = await db.select().from(vendorBills).where(eq(vendorBills.id, bill.billId))
    const [pay] = await db
      .insert(vendorPayments)
      .values({ orgId: a.org.id, number: "VP-000001", partyId: b!.partyId, paymentDate: "2026-11-13", method: "cash", status: "POSTED", currency: b!.currency, amount: 1000 } as never)
      .returning()
    await db.insert(vendorPaymentAllocations).values({ orgId: a.org.id, vendorPaymentId: pay!.id, vendorBillId: bill.billId, allocatedAmount: 1000 })
    const ret = await a.postedBilledReturn("4")
    const id = await a.draftNote(ret.returnLineId, bill.billLineId, "4", "400")
    const posted = await notes.post(a.owner.id, a.org.id, id)
    expect(posted.success, JSON.stringify(posted)).toBe(true)
    if (!posted.success) return
    expect(posted.data).toMatchObject({ allocatedAmount: "0", unappliedAmount: "400" })

    // Another open bill of the same supplier (inserted directly, like the payment above).
    const [other] = await db
      .insert(vendorBills)
      .values({
        orgId: a.org.id,
        number: "BILL-000002",
        partyId: b!.partyId,
        invoiceDate: "2026-11-14",
        dueDate: "2026-11-14",
        currency: b!.currency,
        subtotalAmount: 250,
        taxAmount: 0,
        totalAmount: 250,
        status: "POSTED",
      } as never)
      .returning()

    const overBill = await notes.apply(a.owner.id, a.org.id, id, { vendorBillId: other!.id, amountMinor: "251" })
    expect(overBill).toMatchObject({ success: false, error: "SUPPLIER_CREDIT_NOTE_EXCEEDS_BILL_OUTSTANDING" })
    const applied = await notes.apply(a.owner.id, a.org.id, id, { vendorBillId: other!.id, amountMinor: "250" })
    expect(applied.success, JSON.stringify(applied)).toBe(true)
    if (!applied.success) return
    expect(applied.data).toMatchObject({ allocatedAmount: "250", refundedAmount: "0", unappliedAmount: "150" })
    expect(applied.data.allocations).toEqual([expect.objectContaining({ vendorBillId: other!.id, allocatedAmount: "250" })])

    const overRefund = await notes.refund(a.owner.id, a.org.id, id, { amountMinor: "151", method: "cash", refundDate: "2026-11-16" })
    expect(overRefund).toMatchObject({ success: false, error: "SUPPLIER_CREDIT_NOTE_EXCEEDS_UNAPPLIED" })
    const linesBefore = await a.journalLines()
    const refundKey = "44444444-4444-4444-8444-444444444444"
    const refunded = await notes.refund(a.owner.id, a.org.id, id, { amountMinor: "150", method: "bank", refundDate: "2026-11-16", idempotencyKey: refundKey })
    expect(refunded.success, JSON.stringify(refunded)).toBe(true)
    if (!refunded.success) return
    expect(refunded.data).toMatchObject({ allocatedAmount: "250", refundedAmount: "150", unappliedAmount: "0" })
    expect(await a.journalLines()).toBe(linesBefore + 2)

    // Idempotent retry with the same key returns the first refund; no second journal, no second payment.
    const replay = await notes.refund(a.owner.id, a.org.id, id, { amountMinor: "150", method: "bank", refundDate: "2026-11-16", idempotencyKey: refundKey })
    expect(replay.success, JSON.stringify(replay)).toBe(true)
    if (!replay.success) return
    expect(replay.data).toMatchObject({ allocatedAmount: "250", refundedAmount: "150", unappliedAmount: "0" })
    expect(await a.journalLines()).toBe(linesBefore + 2)

    const again = await notes.refund(a.owner.id, a.org.id, id, { amountMinor: "1", method: "cash", refundDate: "2026-11-17" })
    expect(again).toMatchObject({ success: false, error: "SUPPLIER_CREDIT_NOTE_NO_UNAPPLIED" })
    const reversed = await notes.reverse(a.owner.id, a.org.id, id, { reason: "Supplier withdrew it" })
    expect(reversed).toMatchObject({ success: false, error: "SUPPLIER_CREDIT_NOTE_SETTLED" })
  })

  it("refuses a credit above the billed value of the credited quantity, and quantity above what was returned", async () => {
    const a = await arrange("fifo")
    const bill = await a.billAll()
    const ret = await a.postedBilledReturn("4")
    const over = await notes.post(a.owner.id, a.org.id, await a.draftNote(ret.returnLineId, bill.billLineId, "4", "401"))
    expect(over).toMatchObject({ success: false, error: "SUPPLIER_CREDIT_NOTE_EXCEEDS_BILLED_VALUE" })
    const qty = await notes.post(a.owner.id, a.org.id, await a.draftNote(ret.returnLineId, bill.billLineId, "5", "500"))
    expect(qty).toMatchObject({ success: false, error: "SUPPLIER_CREDIT_NOTE_EXCEEDS_RETURNED" })
  })

  it("limits the cumulative credit across notes", async () => {
    const a = await arrange("fifo")
    const bill = await a.billAll()
    const ret = await a.postedBilledReturn("4")
    expect((await notes.post(a.owner.id, a.org.id, await a.draftNote(ret.returnLineId, bill.billLineId, "2", "200"))).success).toBe(true)
    const second = await notes.post(a.owner.id, a.org.id, await a.draftNote(ret.returnLineId, bill.billLineId, "2", "201"))
    expect(second).toMatchObject({ success: false, error: "SUPPLIER_CREDIT_NOTE_EXCEEDS_BILLED_VALUE" })
    expect((await notes.post(a.owner.id, a.org.id, await a.draftNote(ret.returnLineId, bill.billLineId, "2", "200"))).success).toBe(true)
    const third = await notes.post(a.owner.id, a.org.id, await a.draftNote(ret.returnLineId, bill.billLineId, "1", "1"))
    expect(third).toMatchObject({ success: false, error: "SUPPLIER_CREDIT_NOTE_EXCEEDS_RETURNED" })
  })

  it("books a price difference to variance and keeps the journal balanced", async () => {
    const a = await arrange("fifo")
    const bill = await a.billAll()
    const ret = await a.postedBilledReturn("4")
    const posted = await notes.post(a.owner.id, a.org.id, await a.draftNote(ret.returnLineId, bill.billLineId, "4", "380"))
    expect(posted.success, JSON.stringify(posted)).toBe(true)
    if (!posted.success) return
    expect(posted.data.engineCostAmount).toBe("400")
    expect(await a.grni()).toBe(0)
  })

  it("blocks reversing the return or the bill while a posted credit note exists, then allows it after the note is reversed", async () => {
    const a = await arrange("fifo")
    const bill = await a.billAll()
    const ret = await a.postedBilledReturn("4")
    const id = await a.draftNote(ret.returnLineId, bill.billLineId, "4", "400")
    expect((await notes.post(a.owner.id, a.org.id, id)).success).toBe(true)
    const blockedReturn = await returns.reverse(a.owner.id, a.org.id, ret.returnId, { reason: "Wrong" })
    expect(blockedReturn).toMatchObject({ success: false, error: "PURCHASE_RETURN_HAS_DOWNSTREAM" })
    const reversed = await notes.reverse(a.owner.id, a.org.id, id, { reason: "Supplier withdrew it" })
    expect(reversed.success, JSON.stringify(reversed)).toBe(true)
    if (!reversed.success) return
    expect(reversed.data.status).toBe("REVERSED")
    expect(reversed.data.allocations).toEqual([])
    expect(await a.grni()).toBe(-400)
    expect((await returns.reverse(a.owner.id, a.org.id, ret.returnId, { reason: "Wrong" })).success).toBe(true)
  })

  it("rejects a draft that mixes an unbilled return or a bill line of another receipt line", async () => {
    const a = await arrange("fifo")
    const bill = await a.billAll()
    const unbilledId = await a.draftReturn("2")
    const created = await notes.create(a.owner.id, a.org.id, {
      creditDate: "2026-11-15",
      lines: [{ purchaseReturnLineId: unbilledId, vendorBillLineId: bill.billLineId, quantity: "2", creditValue: "200" }],
    })
    expect(created.success).toBe(false)
  })

  it("AP side: the bill's outstanding, AP and GRNI reconciliation and the pending view follow the credit note", async () => {
    const { vendorBillService } = await import("../vendor-bill/index.js")
    const a = await arrange("fifo")
    const bill = await a.billAll()
    const ret = await a.postedBilledReturn("4")
    const pendingBefore = await notes.pending(a.owner.id, a.org.id, {})
    expect(pendingBefore.success && pendingBefore.data).toMatchObject({ totalPendingCostAmount: "400" })
    expect(pendingBefore.success && pendingBefore.data.items[0]).toMatchObject({ purchaseReturnId: ret.returnId, returnedCostAmount: "400", creditedCostAmount: "0", pendingCostAmount: "400" })
    const recBefore = await vendorBillService.apReconciliation(a.owner.id, a.org.id)
    expect(recBefore.success && recBefore.data.goodsReceivedNotInvoiced.balanced).toBe(true)

    const id = await a.draftNote(ret.returnLineId, bill.billLineId, "4", "400")
    expect((await notes.post(a.owner.id, a.org.id, id)).success).toBe(true)
    const billAfter = await vendorBillService.get(a.owner.id, a.org.id, bill.billId)
    expect(billAfter.success && billAfter.data).toMatchObject({ paidAmount: "0", creditedAmount: "400", outstandingAmount: "600" })
    const rec = await vendorBillService.apReconciliation(a.owner.id, a.org.id)
    expect(rec.success && rec.data.accountsPayable.balanced).toBe(true)
    expect(rec.success && rec.data.goodsReceivedNotInvoiced.balanced).toBe(true)
    const pendingAfter = await notes.pending(a.owner.id, a.org.id, {})
    expect(pendingAfter.success && pendingAfter.data).toMatchObject({ items: [], totalPendingCostAmount: "0" })
  })

  it.skipIf(!realTx)("rolls the whole post back when the journal fails", async () => {
    const a = await arrange("fifo")
    const bill = await a.billAll()
    const ret = await a.postedBilledReturn("4")
    const id = await a.draftNote(ret.returnLineId, bill.billLineId, "4", "400")
    const linesBefore = await a.journalLines()
    vi.spyOn(accounting, "postBusinessEvent").mockResolvedValue({ success: false, error: "ACCOUNTING_FAILED", msg: "forced by test" } as never)
    const res = await notes.post(a.owner.id, a.org.id, id)
    expect(res).toMatchObject({ success: false, error: "SUPPLIER_CREDIT_NOTE_POSTING_FAILED" })
    expect(await a.journalLines()).toBe(linesBefore)
    vi.restoreAllMocks()
    const detail = await notes.get(a.owner.id, a.org.id, id)
    expect(detail.success && detail.data).toMatchObject({ status: "DRAFT", allocations: [] })
    expect((await notes.post(a.owner.id, a.org.id, id)).success).toBe(true)
  })

  it.skipIf(!realTx)("rolls the whole reverse back when the journal reversal fails", async () => {
    const a = await arrange("fifo")
    const bill = await a.billAll()
    const ret = await a.postedBilledReturn("4")
    const id = await a.draftNote(ret.returnLineId, bill.billLineId, "4", "400")
    expect((await notes.post(a.owner.id, a.org.id, id)).success).toBe(true)
    vi.spyOn(accounting, "reverseJournalEntry").mockResolvedValue({ success: false, error: "ACCOUNTING_FAILED", msg: "forced by test" } as never)
    const res = await notes.reverse(a.owner.id, a.org.id, id, { reason: "Test" })
    expect(res).toMatchObject({ success: false, error: "SUPPLIER_CREDIT_NOTE_POSTING_FAILED" })
    vi.restoreAllMocks()
    const detail = await notes.get(a.owner.id, a.org.id, id)
    expect(detail.success && detail.data).toMatchObject({ status: "POSTED", allocatedAmount: "400" })
    expect(detail.success && detail.data.allocations.length).toBe(1)
  })
  it("#1062: joined document numbers keep their own table's value, and the SQL carries the aliases", async () => {
    const a = await arrange("fifo")
    const bill = await a.billAll()
    const ret = await a.postedBilledReturn("4")
    const id = await a.draftNote(ret.returnLineId, bill.billLineId, "4", "400")

    // Every joined number is a value no other joined row shares, so a collapsed
    // column cannot hide behind an equal value.
    await db.update(supplierCreditNotes).set({ number: "SCN-000101" }).where(eq(supplierCreditNotes.id, id))
    await db.update(purchaseReceipts).set({ number: "PR-000202" }).where(eq(purchaseReceipts.id, a.receiptId))
    await db.update(purchaseReturns).set({ number: "PRT-000303" }).where(eq(purchaseReturns.id, ret.returnId))
    await db.update(vendorBills).set({ number: "BILL-000404" }).where(eq(vendorBills.id, bill.billId))

    const repo = createSupplierCreditNoteRepository({ db })
    const detail = await repo.findDetail(a.org.id, id)
    expect(detail).not.toBeNull()
    expect(detail!.row.number).toBe("SCN-000101")
    expect(detail!.row.purchaseReceiptNumber).toBe("PR-000202")
    expect(detail!.lines).toHaveLength(1)
    expect(detail!.lines[0]!.purchaseReturnNumber).toBe("PRT-000303")
    expect(detail!.lines[0]!.vendorBillNumber).toBe("BILL-000404")
    expect(detail!.lines[0]!.purchaseReturnNumber).not.toBe(detail!.lines[0]!.vendorBillNumber)

    const listed = await repo.list(a.org.id, {})
    expect(listed).toHaveLength(1)
    expect(listed[0]!.row.number).toBe("SCN-000101")
    expect(listed[0]!.row.purchaseReceiptNumber).toBe("PR-000202")

    const pending = await repo.pendingCredits(a.org.id, {})
    expect(pending).toHaveLength(1)
    expect(pending[0]!.purchaseReturnNumber).toBe("PRT-000303")
    expect(pending[0]!.purchaseReceiptNumber).toBe("PR-000202")
    expect(pending[0]!.purchaseReturnNumber).not.toBe(pending[0]!.purchaseReceiptNumber)

    // The regression test for the #1060 convention, per AGENTS.md: built from the
    // repository's own select objects (not a copy), so removing an alias fails this.
    // The mapped Drizzle path reads rows by position, so the value assertions above
    // are shape coverage; this generated-SQL assertion is what pins the fix.
    const aliasCases = [
      {
        sql: db.select(supplierCreditNoteDetailLineSelect).from(supplierCreditNoteLines).toSQL().sql,
        aliases: ["item_name", "purchase_return_number", "vendor_bill_number"],
      },
      {
        sql: db.select(supplierCreditNoteAllocationSelect).from(supplierCreditNoteAllocations).toSQL().sql,
        aliases: ["vendor_bill_number"],
      },
      {
        sql: db.select(supplierCreditNoteHeadSelect).from(supplierCreditNotes).toSQL().sql,
        aliases: ["party_name", "purchase_receipt_number"],
      },
      {
        sql: db.select(pendingSupplierCreditSelect).from(purchaseReturnLines).toSQL().sql,
        aliases: [
          "purchase_return_id",
          "purchase_return_number",
          "purchase_return_date",
          "purchase_return_currency",
          "party_id",
          "party_name",
          "purchase_receipt_id",
          "purchase_receipt_number",
          "returned_cost",
          "credited_cost",
        ],
      },
    ]
    for (const { sql, aliases } of aliasCases) {
      for (const alias of aliases) expect(sql).toContain(`as "${alias}"`)
    }
  })

})
