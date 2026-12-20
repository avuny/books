import { afterEach, beforeAll, describe, expect, it, vi } from "vitest"
import { and, eq, isNull } from "drizzle-orm"
import { inventoryItems, items, journalEntryLines, units, warehouseLocations } from "@avuny/db"
import { createTestApp, createUserWithOrganization, expectFailure, expectOk, type TestApp } from "../../test-support/index.js"

/** The figures a refusal carries (#1652), as they arrive on `meta.refusal`. */
type Refusal = {
  purchaseReceiptLineId: string
  against: "BILLED" | "UNBILLED"
  requestedBaseQty: string
  billedRemainingBaseQty: string
  unbilledRemainingBaseQty: string
}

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
    return { owner, org, partyId: party.id, receiptId: draft.id, receiptLineId, onHand, journalLines, draftReturn, binId: bin!.id }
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

  // #1652 criterion (b): when the refusal is genuine it should say what remains. The message stays the
  // translated one and carries no number, so the figures travel in `meta.refusal`, which is what the screen
  // renders: the quantities the server counted in the same locked read the refusal was decided on.
  it("knows what remains when the return genuinely exceeds it (#1652)", async () => {
    const a = await arrange("fifo")
    expect((await returns.post(a.owner.id, a.org.id, await a.draftReturn("7"))).success).toBe(true)
    const over = await returns.post(a.owner.id, a.org.id, await a.draftReturn("4"))
    expect(over).toMatchObject({ success: false, error: "PURCHASE_RETURN_EXCEEDS_RETURNABLE" })
    if (!over.success) {
      const refusal = over.meta?.refusal as Refusal
      expect(refusal.against).toBe("UNBILLED")
      expect(Number(refusal.requestedBaseQty)).toBe(4)
      expect(Number(refusal.unbilledRemainingBaseQty)).toBe(3)
      expect(Number(refusal.billedRemainingBaseQty)).toBe(0)
    }
    expect(await a.onHand()).toBe(3)
  })

  // #1652 criterion (b) over HTTP: the refusal answers with the figures it decided on, and the message stays
  // the translated one, so a screen in either language shows the same sentence and the same number.
  it("answers a refused return with the figures it decided on (#1652)", async () => {
    const a = await arrange("fifo")
    expectOk(await a.owner.api.post(`/purchaseReturn/organizations/${a.org.id}/purchase-returns/${await a.draftReturn("7")}/post`), 200)
    const res = await a.owner.api.post(`/purchaseReturn/organizations/${a.org.id}/purchase-returns/${await a.draftReturn("4")}/post`)
    const body = expectFailure(res, 409, "PURCHASE_RETURN_EXCEEDS_RETURNABLE")
    expect(body.message).toBe("The returned quantity is more than what can still be returned for this line")
    const refusal = (body.meta as { refusal: Refusal }).refusal
    expect(refusal.against).toBe("UNBILLED")
    expect(Number(refusal.requestedBaseQty)).toBe(4)
    expect(Number(refusal.unbilledRemainingBaseQty)).toBe(3)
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
    if (!res.success) {
      const refusal = res.meta?.refusal as Refusal
      expect(refusal.against).toBe("BILLED")
      expect(Number(refusal.billedRemainingBaseQty)).toBe(0)
      expect(Number(refusal.unbilledRemainingBaseQty)).toBe(10)
    }
    expect(await a.onHand()).toBe(10)
  })

  // #1652 review (agent-022, 7876149156): the new code resolved to its raw key over HTTP because the server keeps its
  // own locale copy, and the HTTP test pinned the message only for the code that already existed. Both languages are
  // pinned here so a missing copy fails this test instead of reaching a person as `errors.PURCHASE_RETURN_...`.
  it("answers the billed-not-posted refusal with a translated message in both languages", async () => {
    const a = await arrange("fifo")
    const created = await a.owner.api.post<{ id: string }>(`/purchaseReturn/organizations/${a.org.id}/purchase-receipts/${a.receiptId}/returns`, {
      json: { returnDate: "2026-11-10", reason: "Damaged", lines: [{ purchaseReceiptLineId: a.receiptLineId, locationId: a.binId, quantity: "2", against: "BILLED" }] },
    })
    const draftId = expectOk(created, 201).id
    const en = await a.owner.api.post(`/purchaseReturn/organizations/${a.org.id}/purchase-returns/${draftId}/post`)
    const enBody = expectFailure(en, 409, "PURCHASE_RETURN_BILLED_NOT_POSTED")
    expect(enBody.message).toBe("Nothing billed is posted for this line yet. Post the vendor bill first, then return against the billed quantity")
    const ar = await a.owner.api.withLang("ar").post(`/purchaseReturn/organizations/${a.org.id}/purchase-returns/${draftId}/post`)
    const arBody = expectFailure(ar, 409, "PURCHASE_RETURN_BILLED_NOT_POSTED")
    expect(arBody.message).not.toContain("errors.")
    expect(arBody.message).not.toBe(enBody.message)
  })

  // #1652 review: a bill that IS posted and whose billed quantity is used up also leaves the billed bucket at zero.
  // That person must not be told to post a bill they already posted; the ordinary refusal names what is left instead.
  it("does not tell a line with a posted, used-up bill to post the bill (#1652)", async () => {
    const a = await arrange("fifo")
    // Bill only 4 of the 10 accepted, so 6 stay unbilled and the billed bucket can be exhausted by a return.
    const bill = expectOk(
      await a.owner.api.post<{ id: string; lines: { billedBaseQty: string }[] }>(`/vendorBill/organizations/${a.org.id}/vendor-bills`, {
        json: {
          partyId: a.partyId,
          invoiceDate: "2026-11-12",
          supplierInvoiceNumber: "INV-1652-EXHAUSTED",
          lines: [{ purchaseReceiptLineId: a.receiptLineId, billedQty: "4", netAmountMinor: "40000", taxRateBps: 0 }],
        },
      }),
      201
    )
    expect(Number(bill.lines[0]!.billedBaseQty)).toBe(4)
    expect((await bills.post(a.owner.id, a.org.id, bill.id)).success).toBe(true)
    // Return the whole billed quantity: the billed bucket is now used up while 6 remain unbilled.
    expect((await returns.post(a.owner.id, a.org.id, await a.draftReturn("4", "BILLED"))).success).toBe(true)
    const res = await a.owner.api.post(`/purchaseReturn/organizations/${a.org.id}/purchase-returns/${await a.draftReturn("2", "BILLED")}/post`)
    const body = expectFailure(res, 409)
    expect(body.code).not.toBe("PURCHASE_RETURN_BILLED_NOT_POSTED")
    expect(body.code).toBe("PURCHASE_RETURN_EXCEEDS_RETURNABLE")
    const refusal = (body.meta as { refusal: Refusal }).refusal
    expect(Number(refusal.billedRemainingBaseQty)).toBe(0)
    expect(Number(refusal.unbilledRemainingBaseQty)).toBe(6)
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
