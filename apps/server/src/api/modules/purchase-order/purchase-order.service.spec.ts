import { beforeEach, describe, expect, it } from "vitest"
import { PurchaseOrderErrorCode as Err, RoleErrorCode, type CreatePurchaseOrderInput } from "@avuny/contracts"
import { createPurchaseOrderService } from "./purchase-order.service.js"
import { FakeTax } from "../tax/tax-port.testing.js"
import {
  FakeProjection,
  InMemoryPurchaseOrderRepository,
  allowAll,
  denyAll,
  noopActivityLog,
  okItems,
  okLocations,
  okOrgSettings,
  okSuppliers,
  okTerms,
} from "./testing.js"

const orgId = "11111111-1111-4111-a111-111111111111"
const actorId = "22222222-2222-4222-a222-222222222222"
const partyId = "33333333-3333-4333-a333-333333333333"
const warehouseId = "44444444-4444-4444-a444-444444444444"
const locationId = "55555555-5555-4555-a555-555555555555"
const itemA = "66666666-6666-4666-a666-666666666666"
const itemB = "77777777-7777-4777-a777-777777777777"

const line = (over: Record<string, unknown> = {}) => ({
  itemId: itemA,
  locationId,
  unitId: "pc",
  orderedQty: "10",
  unitPrice: "2500",
  discountAmount: "0",
  discountRateBps: 0,
  taxRateBps: 0,
  ...over,
})

const input = (over: Partial<CreatePurchaseOrderInput> = {}) =>
  ({
    partyId,
    orderDate: "2026-11-26",
    warehouseId,
    lines: [line()],
    ...over,
  }) as CreatePurchaseOrderInput

describe("PurchaseOrderService", () => {
  let repo: InMemoryPurchaseOrderRepository
  let projection: FakeProjection
  let overrides: Partial<Parameters<typeof createPurchaseOrderService>[0]>
  const make = () =>
    createPurchaseOrderService({
      repository: repo,
      items: okItems,
      locations: okLocations,
      suppliers: okSuppliers,
      paymentTerms: okTerms,
      orgSettings: okOrgSettings,
      projection,
      permissions: allowAll,
      activityLog: noopActivityLog,
      ...overrides,
    })

  beforeEach(() => {
    repo = new InMemoryPurchaseOrderRepository()
    projection = new FakeProjection()
    overrides = {}
  })

  const createDraft = async (over: Partial<CreatePurchaseOrderInput> = {}) => {
    const res = await make().create(actorId, orgId, input(over))
    if (!res.success) throw new Error(`create failed: ${res.error}`)
    return res.data
  }

  describe("create", () => {
    it("creates a draft with computed amounts, base quantities and the default payment term", async () => {
      const po = await createDraft({ lines: [line({ unitId: "box", orderedQty: "2", unitPrice: "1000", discountAmount: "500" })] })
      expect(po.number).toBe("PO-000001")
      expect(po.status).toBe("DRAFT")
      expect(po.currency).toBe("EGP")
      expect(po.paymentTermName).toBe("Due on receipt")
      expect(po.lines[0]).toMatchObject({ orderedBaseQty: "24", lineNetAmount: "1500", discountAmount: "500" })
      expect(po).toMatchObject({ subtotalAmount: "2000", discountAmount: "500", totalAmount: "1500" })
      expect(projection.calls).toHaveLength(0)
    })

    it("consumes one quota unit for the new order, inside the create", async () => {
      const calls: { orgId: string; documentId: string }[] = []
      overrides = { quota: { consume: async (_tx, i) => (calls.push(i), { ok: true as const }) } }
      const po = await createDraft()
      expect(calls).toEqual([{ orgId, documentId: po.id }])
    })

    it("refuses with PURCHASE_ORDER_LIMIT_REACHED when the quota is used up", async () => {
      overrides = { quota: { consume: async () => ({ ok: false as const, limit: 50, used: 50 }) } }
      const res = await make().create(actorId, orgId, input())
      expect(res.success).toBe(false)
      if (!res.success) expect(res.error).toBe(Err.PURCHASE_ORDER_LIMIT_REACHED)
    })

    it("numbers sequentially and retries when a number is taken", async () => {
      await createDraft()
      repo.takenSuffixes.add(2)
      const second = await createDraft()
      expect(second.number).toBe("PO-000003")
    })

    it("rejects a caller without permission", async () => {
      overrides = { permissions: denyAll }
      const res = await make().create(actorId, orgId, input())
      expect(res).toMatchObject({ success: false, error: RoleErrorCode.ROLE_PERMISSION_DENIED })
    })

    it("rejects a party that is not an active vendor", async () => {
      overrides = { suppliers: { assertActiveVendor: async () => ({ ok: false, reason: "party_not_vendor" }) } }
      expect(await make().create(actorId, orgId, input())).toMatchObject({ error: Err.PURCHASE_ORDER_PARTY_NOT_VENDOR })
    })

    it("rejects a discount larger than the line gross", async () => {
      const res = await make().create(actorId, orgId, input({ lines: [line({ unitPrice: "100", orderedQty: "1", discountAmount: "101" })] }))
      expect(res).toMatchObject({ error: Err.PURCHASE_ORDER_DISCOUNT_EXCEEDS_LINE })
    })

    it("rejects a line that has both a discount rate and a discount amount", async () => {
      const res = await make().create(actorId, orgId, input({ lines: [line({ discountRateBps: 1000, discountAmount: "5" })] }))
      expect(res).toMatchObject({ error: Err.PURCHASE_ORDER_DISCOUNT_CONFLICT })
    })

    it("applies a discount rate then tax per line and totals them on the header", async () => {
      // line 1: 10 x 2500 = 25000 gross; 10% off = 2500; net 22500; 14% tax = 3150; total 25650
      // line 2: 3 x 333 = 999 gross; no discount; 5% tax = 49.95 -> 50; total 1049
      const po = await createDraft({
        lines: [
          line({ discountRateBps: 1000, taxRateBps: 1400 }),
          line({ itemId: itemB, orderedQty: "3", unitPrice: "333", taxRateBps: 500 }),
        ],
      })
      expect(po.lines[0]).toMatchObject({
        discountRateBps: 1000,
        taxRateBps: 1400,
        discountAmount: "2500",
        lineNetAmount: "22500",
        taxAmount: "3150",
        lineTotalAmount: "25650",
      })
      expect(po.lines[1]).toMatchObject({ lineNetAmount: "999", taxAmount: "50", lineTotalAmount: "1049" })
      expect(po).toMatchObject({
        subtotalAmount: "25999",
        discountAmount: "2500",
        taxAmount: "3200",
        totalAmount: "26699",
      })
    })

    it("recomputes tax and totals when lines are replaced on update", async () => {
      const svc = make()
      const po = await createDraft({ lines: [line({ taxRateBps: 1000 })] })
      const res = await svc.update(actorId, orgId, po.id, { lines: [line({ unitPrice: "1000", taxRateBps: 2000 })] })
      expect(res.success && res.data).toMatchObject({ subtotalAmount: "10000", taxAmount: "2000", totalAmount: "12000" })
    })

    it("requires a warehouse on the header or the line", async () => {
      const res = await make().create(actorId, orgId, input({ warehouseId: null }))
      expect(res).toMatchObject({ error: Err.PURCHASE_ORDER_WAREHOUSE_REQUIRED })
    })

    it("maps location and item failures to purchase order codes", async () => {
      overrides = { locations: { validate: async () => ({ ok: false, reason: "location_blocked" }) } }
      expect(await make().create(actorId, orgId, input())).toMatchObject({ error: Err.PURCHASE_ORDER_LOCATION_BLOCKED })
      overrides = { items: { resolve: async () => ({ ok: false, reason: "item_inactive" }) } }
      expect(await make().create(actorId, orgId, input())).toMatchObject({ error: Err.PURCHASE_ORDER_ITEM_INACTIVE })
    })

    it("rejects an inactive payment term", async () => {
      overrides = { paymentTerms: { ...okTerms, get: async () => ({ ...(await okTerms.get("", "")!)!, isActive: false }) } }
      const res = await make().create(actorId, orgId, input({ paymentTermId: "10000000-0000-4000-a000-000000000001" }))
      expect(res).toMatchObject({ error: Err.PURCHASE_ORDER_PAYMENT_TERM_INACTIVE })
    })
  })

  describe("update and delete", () => {
    it("replaces lines and recomputes totals on a draft", async () => {
      const po = await createDraft()
      const res = await make().update(actorId, orgId, po.id, { lines: [line({ orderedQty: "1", unitPrice: "700" })] })
      expect(res.success && res.data.totalAmount).toBe("700")
      expect(res.success && res.data.lines).toHaveLength(1)
    })

    it("refuses to edit or delete a confirmed order", async () => {
      const po = await createDraft()
      await make().confirm(actorId, orgId, po.id)
      expect(await make().update(actorId, orgId, po.id, { notes: "x" })).toMatchObject({ error: Err.PURCHASE_ORDER_NOT_EDITABLE })
      expect(await make().delete(actorId, orgId, po.id)).toMatchObject({ error: Err.PURCHASE_ORDER_NOT_DELETABLE })
    })

    it("deletes a draft", async () => {
      const po = await createDraft()
      expect((await make().delete(actorId, orgId, po.id)).success).toBe(true)
      expect(await make().get(actorId, orgId, po.id)).toMatchObject({ error: Err.PURCHASE_ORDER_NOT_FOUND })
    })
  })

  describe("confirm", () => {
    it("confirms and adds ordered base quantity to on-order", async () => {
      const po = await createDraft({ lines: [line({ unitId: "box", orderedQty: "2" })] })
      const res = await make().confirm(actorId, orgId, po.id)
      expect(res.success && res.data.status).toBe("CONFIRMED")
      expect(projection.netOnOrder(itemA)).toBe(24)
    })

    it("cannot confirm twice", async () => {
      const po = await createDraft()
      await make().confirm(actorId, orgId, po.id)
      expect(await make().confirm(actorId, orgId, po.id)).toMatchObject({ error: Err.PURCHASE_ORDER_ALREADY_CONFIRMED })
    })

    it("re-validates the supplier at confirmation", async () => {
      const po = await createDraft()
      overrides = { suppliers: { assertActiveVendor: async () => ({ ok: false, reason: "party_inactive" }) } }
      expect(await make().confirm(actorId, orgId, po.id)).toMatchObject({ error: Err.PURCHASE_ORDER_PARTY_INACTIVE })
      expect(projection.calls).toHaveLength(0)
    })
  })

  describe("close", () => {
    it("releases the unshipped quantity only", async () => {
      const po = await createDraft({ lines: [line({ orderedQty: "10" })] })
      await make().confirm(actorId, orgId, po.id)
      repo.lines[0]!.shippedBaseQty = "4"
      const res = await make().close(actorId, orgId, po.id, { reason: "Supplier short" })
      expect(res.success && res.data.status).toBe("CLOSED")
      expect(repo.lines[0]!.cancelledBaseQty).toBe("6")
      expect(projection.netOnOrder(itemA)).toBe(10 - 6)
    })

    it("rejects drafts and already closed orders", async () => {
      const po = await createDraft()
      expect(await make().close(actorId, orgId, po.id, { reason: "x" })).toMatchObject({ error: Err.PURCHASE_ORDER_NOT_OPEN })
      await make().confirm(actorId, orgId, po.id)
      await make().close(actorId, orgId, po.id, { reason: "x" })
      expect(await make().close(actorId, orgId, po.id, { reason: "x" })).toMatchObject({ error: Err.PURCHASE_ORDER_ALREADY_CLOSED })
    })
  })

  describe("cancel", () => {
    it("cancels a draft without touching on-order", async () => {
      const po = await createDraft()
      const res = await make().cancel(actorId, orgId, po.id, {})
      expect(res.success && res.data.status).toBe("CANCELLED")
      expect(projection.calls).toHaveLength(0)
    })

    it("cancels an untouched confirmed order and releases everything", async () => {
      const po = await createDraft({ lines: [line({ orderedQty: "5" }), line({ itemId: itemB, orderedQty: "3" })] })
      await make().confirm(actorId, orgId, po.id)
      await make().cancel(actorId, orgId, po.id, { reason: "Duplicate" })
      expect(projection.netOnOrder(itemA)).toBe(0)
      expect(projection.netOnOrder(itemB)).toBe(0)
    })

    it("refuses once something shipped or a shipment exists", async () => {
      const po = await createDraft()
      await make().confirm(actorId, orgId, po.id)
      repo.shipmentOrderIds.add(po.id)
      expect(await make().cancel(actorId, orgId, po.id, {})).toMatchObject({ error: Err.PURCHASE_ORDER_HAS_FULFILLMENT })
    })
  })

  describe("preview and list", () => {
    it("previews the next number with the organization-local date", async () => {
      await createDraft()
      const res = await make().numberPreview(actorId, orgId)
      expect(res.success && res.data).toMatchObject({ number: "PO-000002", currency: "EGP" })
      expect(res.success && res.data.today).toMatch(/^\d{4}-\d{2}-\d{2}$/)
    })

    it("lists with pagination and a status filter", async () => {
      const a = await createDraft()
      await createDraft()
      await make().confirm(actorId, orgId, a.id)
      const res = await make().list(actorId, orgId, { page: 1, pageSize: 10, status: "CONFIRMED" })
      expect(res.success && res.data).toMatchObject({ total: 1, page: 1 })
    })
  })

  describe("tax codes (tax module M3)", () => {
    const VAT = "aaaaaaaa-0000-4000-a000-000000000001"
    const INC = "aaaaaaaa-0000-4000-a000-000000000002"
    const WHT = "aaaaaaaa-0000-4000-a000-000000000003"
    let tax: FakeTax
    beforeEach(() => {
      tax = new FakeTax()
      // Test fixtures only. These are not statutory figures.
      tax.codes.set(VAT, { behavior: "ADDED", bps: 1000 })
      tax.codes.set(INC, { behavior: "INCLUDED", bps: 1000 })
      tax.codes.set(WHT, { behavior: "WITHHELD", bps: 500 })
      overrides = { tax: tax as any }
    })

    it("prices a code line through the tax port at the order date", async () => {
      const po = await createDraft({ lines: [line({ taxCodeId: VAT })] })
      expect(tax.calls[0].taxDate).toBe("2026-11-26")
      expect(po.lines[0]).toMatchObject({ taxCodeId: VAT, lineNetAmount: "25000", taxAmount: "2500", lineTotalAmount: "27500" })
      expect(po).toMatchObject({ subtotalAmount: "25000", taxAmount: "2500", totalAmount: "27500", withheldAmount: "0", taxDate: "2026-11-26" })
    })

    it("treats an inclusive code as part of the price", async () => {
      const po = await createDraft({ lines: [line({ taxCodeId: INC, unitPrice: "1100", orderedQty: "1" })] })
      expect(po.lines[0]).toMatchObject({ lineNetAmount: "1000", taxAmount: "100", lineTotalAmount: "1100" })
      expect(po.totalAmount).toBe("1100")
    })

    it("keeps withholding out of the total and reports it on the header", async () => {
      const po = await createDraft({ lines: [line({ taxCodeId: WHT })] })
      expect(po).toMatchObject({ totalAmount: "25000", withheldAmount: "1250" })
    })

    it("leaves legacy rate lines exactly as before and allows them next to code lines", async () => {
      const po = await createDraft({ lines: [line({ taxRateBps: 1400 }), line({ taxCodeId: VAT })] })
      expect(po.lines[0]).toMatchObject({ taxCodeId: null, taxAmount: "3500" })
      expect(po.lines[1]).toMatchObject({ taxAmount: "2500" })
      expect(po.taxAmount).toBe("6000")
    })

    it("refuses a line with both a code and a legacy rate", async () => {
      const res = await make().create(actorId, orgId, input({ lines: [line({ taxCodeId: VAT, taxRateBps: 1400 })] }))
      expect(!res.success && res.error).toBe(Err.PURCHASE_ORDER_TAX_CONFLICT)
    })

    it("maps a tax refusal and a missing tax module to PURCHASE_ORDER_TAX_REJECTED", async () => {
      tax.failWith = "TAX_CODE_INACTIVE"
      const a = await make().create(actorId, orgId, input({ lines: [line({ taxCodeId: VAT })] }))
      expect(!a.success && a.error).toBe(Err.PURCHASE_ORDER_TAX_REJECTED)
      overrides = {}
      const b = await make().create(actorId, orgId, input({ lines: [line({ taxCodeId: VAT })] }))
      expect(!b.success && b.error).toBe(Err.PURCHASE_ORDER_TAX_REJECTED)
    })

    it("re-prices at confirm with the rate effective on the order date and writes the snapshot once", async () => {
      const po = await createDraft({ lines: [line({ taxCodeId: VAT })] })
      tax.codes.set(VAT, { behavior: "ADDED", bps: 1200, rateVersionId: "rate-v2" })
      const res = await make().confirm(actorId, orgId, po.id)
      expect(res.success && res.data).toMatchObject({ status: "CONFIRMED", taxAmount: "3000", totalAmount: "28000", taxDate: "2026-11-26" })
      expect(res.success && res.data.lines[0]?.taxRateVersionId).toBe("rate-v2")
      expect(tax.written).toHaveLength(1)
      expect(tax.written[0]!.documentId).toBe(po.id)
      expect(tax.written[0]!.rows[0]).toMatchObject({ lineId: po.lines[0]!.id, taxCodeId: VAT })
    })

    it("rolls the confirmation back when the tax calculation is refused at confirm", async () => {
      const po = await createDraft({ lines: [line({ taxCodeId: VAT })] })
      tax.failWith = "TAX_RATE_NOT_EFFECTIVE"
      const res = await make().confirm(actorId, orgId, po.id)
      expect(!res.success && res.error).toBe(Err.PURCHASE_ORDER_TAX_REJECTED)
      expect(tax.written).toHaveLength(0)
    })

    it("writes no snapshot for an order without code lines", async () => {
      const po = await createDraft({ lines: [line({ taxRateBps: 1400 })] })
      await make().confirm(actorId, orgId, po.id)
      expect(tax.written).toHaveLength(0)
    })
  })
})
