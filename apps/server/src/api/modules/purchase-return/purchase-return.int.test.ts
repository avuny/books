import { afterEach, beforeAll, describe, expect, it, vi } from "vitest"
import { and, eq, isNull } from "drizzle-orm"
import { inventoryItems, items, journalEntryLines, units, warehouseLocations } from "@avuny/db"
import { createTestApp, createUserWithOrganization, expectOk, type TestApp } from "../../test-support/index.js"

/**
 * Purchase return on a real database (spec PR11 to PR24): own-layer FIFO costing, WAC pool costing, bucket limits,
 * the vendor bill and receipt guards, and atomic rollback. The rollback and concurrency tests need real
 * transactions, so they run only when LOCAL_NEON_WS_PORT points at the wsproxy service (CI sets it).
 */
const realTx = Boolean(process.env.LOCAL_NEON_WS_PORT)

describe("purchase return (integration)", { timeout: 120_000 }, () => {
  let t: TestApp
  let db: typeof import("../../db.js").db
  let returns: typeof import("./index.js").purchaseReturnService
  let receipts: typeof import("../purchase-receipt/index.js").purchaseReceiptService
  let accounting: ReturnType<typeof import("../accounting/index.js").getAccountingService>
  let seedDefaults: typeof import("../warehouse/warehouse.defaults.js").seedInventoryDefaults
  let bills: typeof import("../vendor-bill/index.js").vendorBillService

  beforeAll(async () => {
    t = await createTestApp()
    db = (await import("../../db.js")).db
    returns = (await import("./index.js")).purchaseReturnService
    receipts = (await import("../purchase-receipt/index.js")).purchaseReceiptService
    accounting = (await import("../accounting/index.js")).getAccountingService()
    seedDefaults = (await import("../warehouse/warehouse.defaults.js")).seedInventoryDefaults
    bills = (await import("../vendor-bill/index.js")).vendorBillService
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
    return { owner, org, receiptId: draft.id, receiptLineId, onHand, journalLines, draftReturn, binId: bin!.id }
  }

  it("FIFO: takes the returned goods from the receipt's own layer at its cost, then reverses cleanly", async () => {
    const a = await arrange("fifo")
    expect(await a.onHand()).toBe(10)
    const id = await a.draftReturn("4")
    const posted = await returns.post(a.owner.id, a.org.id, id)
    expect(posted.success, JSON.stringify(posted)).toBe(true)
    if (!posted.success) return
    expect(posted.data.status).toBe("POSTED")
    expect(posted.data.totalCost).toBe("400")
    expect(posted.data.lines[0]!.engineCostAmount).toBe("400")
    expect(posted.data.journalEntryId).toBeTruthy()
    expect(await a.onHand()).toBe(6)

    const reversed = await returns.reverse(a.owner.id, a.org.id, id, { reason: "Supplier refused" })
    expect(reversed.success, JSON.stringify(reversed)).toBe(true)
    expect(await a.onHand()).toBe(10)
    // The restored layer is returnable again at the same cost.
    const again = await returns.post(a.owner.id, a.org.id, await a.draftReturn("10"))
    expect(again.success, JSON.stringify(again)).toBe(true)
    if (again.success) expect(again.data.totalCost).toBe("1000")
  })

  it("WAC: costs the returned goods at the pool average", async () => {
    const a = await arrange("weighted_average")
    const posted = await returns.post(a.owner.id, a.org.id, await a.draftReturn("5"))
    expect(posted.success, JSON.stringify(posted)).toBe(true)
    if (posted.success) expect(posted.data.totalCost).toBe("500")
    expect(await a.onHand()).toBe(5)
  })

  it("refuses more than the receipt line can still return", async () => {
    const a = await arrange("fifo")
    expect((await returns.post(a.owner.id, a.org.id, await a.draftReturn("7"))).success).toBe(true)
    const over = await returns.post(a.owner.id, a.org.id, await a.draftReturn("4"))
    expect(over).toMatchObject({ success: false, error: "PURCHASE_RETURN_EXCEEDS_RETURNABLE" })
    expect(await a.onHand()).toBe(3)
  })

  // #1652 criterion (b): when the refusal is genuine it should name what remains. The service builds
  // that message, but `handleResult` answers with the translated code message and discards
  // `result.msg`, so the figure does not reach the client over HTTP today. This test pins the service
  // side, which is where the number is known, and the HTTP gap is named in the PR rather than papered
  // over here.
  it("knows what remains when the return genuinely exceeds it (#1652)", async () => {
    const a = await arrange("fifo")
    expect((await returns.post(a.owner.id, a.org.id, await a.draftReturn("7"))).success).toBe(true)
    const over = await returns.post(a.owner.id, a.org.id, await a.draftReturn("4"))
    expect(over).toMatchObject({ success: false, error: "PURCHASE_RETURN_EXCEEDS_RETURNABLE" })
    if (!over.success) expect(over.msg).toContain("3.000000 can still be returned")
    expect(await a.onHand()).toBe(3)
  })

  it("refuses a billed line when nothing is billed, and the unbilled bucket shrinks with returns", async () => {
    const a = await arrange("fifo")
    const res = await returns.post(a.owner.id, a.org.id, await a.draftReturn("2", "BILLED"))
    // #1652: this used to answer EXCEEDS_RETURNABLE, which told the user their quantity was wrong when
    // the truth was that nothing billed is posted. The refusal is now its own code, so this assertion
    // moved with it.
    expect(res).toMatchObject({ success: false, error: "PURCHASE_RETURN_BILLED_NOT_POSTED" })
    const returnable = await returns.returnable(a.owner.id, a.org.id, a.receiptId)
    expect(returnable.success && returnable.data.lines[0]).toMatchObject({ unbilledReturnableBaseQty: "10", billedReturnableBaseQty: "0" })
  })

  // #1652: the reported case. 10 received and accepted, all 10 billed on a posted vendor bill,
  // then a return of 2 against the billed bucket. The issue says this is refused with
  // PURCHASE_RETURN_EXCEEDS_RETURNABLE; this test asserts what the code actually does, so the
  // failure names the branch rather than leaving it to a reading of the service.
  it("returns 2 of 10 billed against the billed bucket (#1652)", async () => {
    const a = await arrange("fifo")
    const bill = expectOk(
      await a.owner.api.post<{ id: string; lines: { billedBaseQty: string }[] }>(
        `/vendorBill/organizations/${a.org.id}/vendor-bills/from-receipt`,
        { json: { purchaseReceiptId: a.receiptId, invoiceDate: "2026-11-12", supplierInvoiceNumber: "INV-1652" } }
      ),
      201
    )
    expect(Number(bill.lines[0]!.billedBaseQty)).toBe(10)
    const billed = await bills.post(a.owner.id, a.org.id, bill.id)
    expect(billed.success, JSON.stringify(billed)).toBe(true)

    const returnable = await returns.returnable(a.owner.id, a.org.id, a.receiptId)
    expect(returnable.success && returnable.data.lines[0]).toMatchObject({
      unbilledReturnableBaseQty: "0",
      billedReturnableBaseQty: "10",
    })

    const res = await returns.post(a.owner.id, a.org.id, await a.draftReturn("2", "BILLED"))
    expect(res.success, JSON.stringify(res)).toBe(true)
    if (res.success) expect(Number(res.data.lines[0]!.baseQuantity)).toBe(2)
    expect(await a.onHand()).toBe(8)
  })

  // #1652: the other route to the same refusal. The billed bucket counts only POSTED bills, so a bill
  // that exists but is still a draft makes a fully billed line report nothing returnable against
  // BILLED, and the refusal is the same static message the issue quotes. This test records that
  // behaviour as it is today; the fix that follows has to make the refusal say why.
  it("a draft bill leaves nothing in the billed bucket, and the refusal does not say why (#1652)", async () => {
    const a = await arrange("fifo")
    const bill = expectOk(
      await a.owner.api.post<{ id: string; status: string; lines: { billedBaseQty: string }[] }>(
        `/vendorBill/organizations/${a.org.id}/vendor-bills/from-receipt`,
        { json: { purchaseReceiptId: a.receiptId, invoiceDate: "2026-11-12", supplierInvoiceNumber: "INV-1652-DRAFT" } }
      ),
      201
    )
    expect(bill.status).toBe("DRAFT")

    const returnable = await returns.returnable(a.owner.id, a.org.id, a.receiptId)
    expect(returnable.success).toBe(true)
    if (returnable.success) {
      // The DTO carries quantities as 6-decimal strings, so compare as numbers rather than as text.
      expect(Number(returnable.data.lines[0]!.unbilledReturnableBaseQty)).toBe(10)
      expect(Number(returnable.data.lines[0]!.billedReturnableBaseQty)).toBe(0)
    }

    const res = await returns.post(a.owner.id, a.org.id, await a.draftReturn("2", "BILLED"))
    // #1652: a draft bill is its own refusal. It is not "you asked for more than remains" - the
    // quantity is there, the bill is not posted - and the message says which, with the figure that is
    // actually available, so nobody has to read the code to act on it.
    expect(res).toMatchObject({ success: false, error: "PURCHASE_RETURN_BILLED_NOT_POSTED" })
    if (!res.success) expect(res.msg).toContain("Post the vendor bill first")
    if (!res.success) expect(res.msg).toContain("10.000000 can still be returned unbilled")
    expect(await a.onHand()).toBe(10)
  })

  it("a vendor bill cannot bill returned goods", async () => {
    const a = await arrange("fifo")
    expect((await returns.post(a.owner.id, a.org.id, await a.draftReturn("4"))).success).toBe(true)
    const bill = await a.owner.api.post<{ lines: { billedBaseQty: string }[] }>(`/vendorBill/organizations/${a.org.id}/vendor-bills/from-receipt`, {
      json: { purchaseReceiptId: a.receiptId, invoiceDate: "2026-11-12", supplierInvoiceNumber: "INV-1" },
    })
    const body = expectOk(bill, 201)
    expect(Number(body.lines[0]!.billedBaseQty)).toBe(6)
  })

  it("blocks receipt reversal while a posted return exists", async () => {
    const a = await arrange("fifo")
    const id = await a.draftReturn("4")
    expect((await returns.post(a.owner.id, a.org.id, id)).success).toBe(true)
    const blocked = await receipts.reverse(a.owner.id, a.org.id, a.receiptId, { reason: "Wrong receipt" })
    expect(blocked).toMatchObject({ success: false, error: "PURCHASE_RECEIPT_HAS_RETURNS" })
  })

  it.skipIf(!realTx)("rolls the whole post back when the journal fails", async () => {
    const a = await arrange("fifo")
    const id = await a.draftReturn("4")
    const linesBefore = await a.journalLines()
    vi.spyOn(accounting, "postBusinessEvent").mockResolvedValue({ success: false, error: "ACCOUNTING_FAILED", msg: "forced by test" } as never)
    const res = await returns.post(a.owner.id, a.org.id, id)
    expect(res).toMatchObject({ success: false, error: "PURCHASE_RETURN_POSTING_FAILED" })
    expect(await a.onHand()).toBe(10)
    expect(await a.journalLines()).toBe(linesBefore)
    vi.restoreAllMocks()
    const again = await returns.post(a.owner.id, a.org.id, id)
    expect(again.success, JSON.stringify(again)).toBe(true)
  })

  it.skipIf(!realTx)("rolls the whole reverse back when the journal reversal fails", async () => {
    const a = await arrange("fifo")
    const id = await a.draftReturn("4")
    expect((await returns.post(a.owner.id, a.org.id, id)).success).toBe(true)
    vi.spyOn(accounting, "reverseJournalEntry").mockResolvedValue({ success: false, error: "ACCOUNTING_FAILED", msg: "forced by test" } as never)
    const res = await returns.reverse(a.owner.id, a.org.id, id, { reason: "Test" })
    expect(res).toMatchObject({ success: false, error: "PURCHASE_RETURN_POSTING_FAILED" })
    expect(await a.onHand()).toBe(6)
    const got = await returns.get(a.owner.id, a.org.id, id)
    expect(got.success && got.data.status).toBe("POSTED")
  })

  it.skipIf(!realTx)("a receipt reversal and a return post at the same time never both succeed", async () => {
    const a = await arrange("fifo")
    const id = await a.draftReturn("4")
    const [ret, rev] = await Promise.all([
      returns.post(a.owner.id, a.org.id, id),
      receipts.reverse(a.owner.id, a.org.id, a.receiptId, { reason: "Race" }),
    ])
    expect(ret.success && rev.success).toBe(false)
    expect(ret.success || rev.success).toBe(true)
    if (ret.success) expect(await a.onHand()).toBe(6)
    else expect(await a.onHand()).toBe(0)
  })
})
