import { beforeEach, describe, expect, it, vi } from "vitest"
import { SalesOrderErrorCode as Err, RoleErrorCode, TAX_WRITABLE_LINE_STATUSES, type CreateSalesOrderInput } from "@avuny/contracts"
import { createSalesOrderService } from "./sales-order.service.js"
import {
  FakeReservations,
  FakeTax,
  InMemorySalesOrderRepository,
  allowAll,
  denyAll,
  noopActivityLog,
  okItems,
  okLocations,
  okOrgSettings,
  okCustomers,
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

const input = (over: Partial<CreateSalesOrderInput> = {}) =>
  ({
    partyId,
    orderDate: "2026-11-26",
    warehouseId,
    lines: [line()],
    ...over,
  }) as CreateSalesOrderInput

describe("SalesOrderService", () => {
  let repo: InMemorySalesOrderRepository
  let reservations: FakeReservations
  /**
   * A fake may answer per document only: `make` derives the per-line answer from it, because these tests are
   * about the status a line records, not about the class it was read from. A test that cares about per-line
   * behaviour passes its own `resolveLine`.
   */
  type ServiceDeps = Parameters<typeof createSalesOrderService>[0]
  type Overrides = Omit<Partial<ServiceDeps>, "taxClassification"> & {
    taxClassification?: {
      resolve?: ServiceDeps["taxClassification"]["resolve"]
      resolveLines?: ServiceDeps["taxClassification"]["resolveLines"]
    }
  }
  let overrides: Overrides
  /** The document answer the fakes use unless a test overrides it. */
  const resolveDocTax = async (_orgId: string, _taxDate: string) => {
    const answer = overrides.taxClassification?.resolve
    return answer === undefined
      ? { kind: "TAXED" as const, taxCodeId: null }
      : await answer(_orgId, _taxDate)
  }
  const make = () =>
    createSalesOrderService({
      repository: repo,
      items: okItems,
      locations: okLocations,
      customers: okCustomers,
      paymentTerms: okTerms,
      orgSettings: okOrgSettings,
      reservations,
      permissions: allowAll,
      activityLog: noopActivityLog,
      ...overrides,
      // A fake that answers every line with the document's answer keeps the older tests meaningful: they are
      // about the status a line records, not about the class it was read from. A test that cares about
      // per-line behaviour passes its own `resolveLines`.
      taxClassification: {
        resolve: resolveDocTax,
        resolveLines:
          overrides.taxClassification?.resolveLines ??
          (async (_orgId: string, _taxDate: string, itemIds: readonly string[]) => {
            const answer = await resolveDocTax(orgId, "2026-11-26")
            return new Map<string, Awaited<ReturnType<typeof resolveDocTax>>>(
              itemIds.map((id) => [id, answer] as const)
            )
          }),
      },
    })

  beforeEach(() => {
    repo = new InMemorySalesOrderRepository()
    reservations = new FakeReservations()
    reservations.stock.set(itemA, 1000)
    reservations.stock.set(itemB, 1000)
    overrides = {}
  })

  const createDraft = async (over: Partial<CreateSalesOrderInput> = {}) => {
    const res = await make().create(actorId, orgId, input(over))
    if (!res.success) throw new Error(`create failed: ${res.error}`)
    return res.data
  }

  describe("create", () => {
    it("creates a draft with computed amounts, base quantities and the default payment term", async () => {
      const po = await createDraft({ lines: [line({ unitId: "box", orderedQty: "2", unitPrice: "1000", discountAmount: "500" })] })
      expect(po.number).toBe("SO-000001")
      expect(po.status).toBe("DRAFT")
      expect(po.currency).toBe("EGP")
      expect(po.paymentTermName).toBe("Due on receipt")
      expect(po.lines[0]).toMatchObject({ orderedBaseQty: "24", lineNetAmount: "1500", discountAmount: "500" })
      expect(po).toMatchObject({ subtotalAmount: "2000", discountAmount: "500", totalAmount: "1500" })
      expect(reservations.inputs).toHaveLength(0)
    })

    it("consumes one quota unit for the new order, inside the create", async () => {
      const calls: { orgId: string; documentId: string }[] = []
      overrides = { quota: { consume: async (_tx, i) => (calls.push(i), { ok: true as const }) } }
      const po = await createDraft()
      expect(calls).toEqual([{ orgId, documentId: po.id }])
    })

    it("does not consume quota for an internal order (skipQuota, POS)", async () => {
      let n = 0
      overrides = { quota: { consume: async () => (n++, { ok: true as const }) } }
      const res = await make().create(actorId, orgId, input(), { skipQuota: true })
      expect(res.success).toBe(true)
      expect(n).toBe(0)
    })

    it("refuses with SALES_ORDER_LIMIT_REACHED when the quota is used up", async () => {
      overrides = { quota: { consume: async () => ({ ok: false as const, limit: 50, used: 50 }) } }
      const res = await make().create(actorId, orgId, input())
      expect(res.success).toBe(false)
      if (!res.success) expect(res.error).toBe(Err.SALES_ORDER_LIMIT_REACHED)
    })

    it("numbers sequentially and retries when a number is taken", async () => {
      await createDraft()
      repo.takenSuffixes.add(2)
      const second = await createDraft()
      expect(second.number).toBe("SO-000003")
    })

    it("rejects a caller without permission", async () => {
      overrides = { permissions: denyAll }
      const res = await make().create(actorId, orgId, input())
      expect(res).toMatchObject({ success: false, error: RoleErrorCode.ROLE_PERMISSION_DENIED })
    })

    it("rejects a party that is not an active customer", async () => {
      overrides = { customers: { assertActiveCustomer: async () => ({ ok: false, reason: "party_not_customer" }) } }
      expect(await make().create(actorId, orgId, input())).toMatchObject({ error: Err.SALES_ORDER_PARTY_NOT_CUSTOMER })
    })

    it("rejects a discount larger than the line gross", async () => {
      const res = await make().create(actorId, orgId, input({ lines: [line({ unitPrice: "100", orderedQty: "1", discountAmount: "101" })] }))
      expect(res).toMatchObject({ error: Err.SALES_ORDER_DISCOUNT_EXCEEDS_LINE })
    })

    it("rejects a line that has both a discount rate and a discount amount", async () => {
      const res = await make().create(actorId, orgId, input({ lines: [line({ discountRateBps: 1000, discountAmount: "5" })] }))
      expect(res).toMatchObject({ error: Err.SALES_ORDER_DISCOUNT_CONFLICT })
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
      expect(res).toMatchObject({ error: Err.SALES_ORDER_WAREHOUSE_REQUIRED })
    })

    it("maps location and item failures to sales order codes", async () => {
      // Both the single-line and the batched call have to answer the same way (#1573).
      const blocked = { ok: false as const, reason: "location_blocked" as const }
      overrides = {
        locations: {
          validate: async () => blocked,
          validateMany: async (_o, requests) =>
            new Map(requests.map((r) => [`${r.warehouseId}:${r.locationId}`, blocked])),
        },
      }
      expect(await make().create(actorId, orgId, input())).toMatchObject({ error: Err.SALES_ORDER_LOCATION_BLOCKED })
      const inactive = { ok: false as const, reason: "item_inactive" as const }
      overrides = {
        items: {
          resolve: async () => inactive,
          resolveMany: async (_o, requests) => new Map(requests.map((r) => [`${r.itemId}:${r.unitId}`, inactive])),
        },
      }
      expect(await make().create(actorId, orgId, input())).toMatchObject({ error: Err.SALES_ORDER_ITEM_INACTIVE })
    })

    it("answers the whole basket in one call per port, whatever the line count (#1573)", async () => {
      // The order step cost about six subrequests per line, which is what capped a quick sale at two
      // lines. One call per port per document is the property that removes that ceiling, so it is pinned
      // at the basket size the issue asks for rather than at one line.
      const validateMany = vi.fn(okLocations.validateMany)
      const resolveMany = vi.fn(okItems.resolveMany)
      overrides = {
        locations: { ...okLocations, validateMany },
        items: { ...okItems, resolveMany },
      }
      const lines = Array.from({ length: 20 }, () => line({ orderedQty: "1", unitPrice: "100" }))
      const res = await make().create(actorId, orgId, input({ lines }))
      expect(res.success).toBe(true)
      if (!res.success) return
      expect(res.data.lines).toHaveLength(20)
      expect(validateMany).toHaveBeenCalledTimes(1)
      expect(resolveMany).toHaveBeenCalledTimes(1)
    })

    it("rejects an inactive payment term", async () => {
      overrides = { paymentTerms: { ...okTerms, get: async () => ({ ...(await okTerms.get("", "")!)!, isActive: false }) } }
      const res = await make().create(actorId, orgId, input({ paymentTermId: "10000000-0000-4000-a000-000000000001" }))
      expect(res).toMatchObject({ error: Err.SALES_ORDER_PAYMENT_TERM_INACTIVE })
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
      expect(await make().update(actorId, orgId, po.id, { notes: "x" })).toMatchObject({ error: Err.SALES_ORDER_NOT_EDITABLE })
      expect(await make().delete(actorId, orgId, po.id)).toMatchObject({ error: Err.SALES_ORDER_NOT_DELETABLE })
    })

    it("deletes a draft", async () => {
      const po = await createDraft()
      expect((await make().delete(actorId, orgId, po.id)).success).toBe(true)
      expect(await make().get(actorId, orgId, po.id)).toMatchObject({ error: Err.SALES_ORDER_NOT_FOUND })
    })
  })

  describe("confirm", () => {
    it("confirms and reserves the ordered base quantity", async () => {
      const so = await createDraft({ lines: [line({ unitId: "box", orderedQty: "2" })] })
      const res = await make().confirm(actorId, orgId, so.id)
      expect(res.success && res.data.status).toBe("CONFIRMED")
      expect(res.success && res.data.lines[0]).toMatchObject({ reservedBaseQty: "24", openToDeliverBaseQty: "24", unreservedOpenBaseQty: "0" })
      expect(reservations.inputs[0]).toMatchObject({ sourceType: "SALES_ORDER", policy: "REQUIRE_FULL_RESERVATION" })
    })

    it("refuses to confirm when stock is short under the default policy and leaves the draft intact", async () => {
      reservations.stock.set(itemA, 4)
      const so = await createDraft({ lines: [line({ orderedQty: "10" })] })
      expect(await make().confirm(actorId, orgId, so.id)).toMatchObject({ error: Err.SALES_ORDER_INSUFFICIENT_STOCK })
      const after = await make().get(actorId, orgId, so.id)
      expect(after.success && after.data.status).toBe("DRAFT")
    })

    it("reserves what exists and leaves a backorder under ALLOW_PARTIAL_RESERVATION", async () => {
      reservations.stock.set(itemA, 4)
      const so = await createDraft({ lines: [line({ orderedQty: "10" })] })
      const res = await make().confirm(actorId, orgId, so.id, { policy: "ALLOW_PARTIAL_RESERVATION" })
      expect(res.success && res.data.lines[0]).toMatchObject({ reservedBaseQty: "4", unreservedOpenBaseQty: "6" })
    })

    it("requires some stock on every line under ALLOW_PARTIAL_RESERVATION", async () => {
      reservations.stock.set(itemB, 0)
      const so = await createDraft({ lines: [line(), line({ itemId: itemB })] })
      expect(await make().confirm(actorId, orgId, so.id, { policy: "ALLOW_PARTIAL_RESERVATION" })).toMatchObject({
        error: Err.SALES_ORDER_INSUFFICIENT_STOCK,
      })
    })

    it("confirms with no stock at all under ALLOW_BACKORDER_WITHOUT_RESERVATION", async () => {
      reservations.stock.set(itemA, 0)
      const so = await createDraft()
      const res = await make().confirm(actorId, orgId, so.id, { policy: "ALLOW_BACKORDER_WITHOUT_RESERVATION" })
      expect(res.success && res.data.lines[0]).toMatchObject({ reservedBaseQty: "0", unreservedOpenBaseQty: "10" })
    })

    it("cannot confirm twice", async () => {
      const so = await createDraft()
      await make().confirm(actorId, orgId, so.id)
      expect(await make().confirm(actorId, orgId, so.id)).toMatchObject({ error: Err.SALES_ORDER_ALREADY_CONFIRMED })
    })

    it("re-validates the customer at confirmation", async () => {
      const so = await createDraft()
      overrides = { customers: { assertActiveCustomer: async () => ({ ok: false, reason: "party_inactive" }) } }
      expect(await make().confirm(actorId, orgId, so.id)).toMatchObject({ error: Err.SALES_ORDER_PARTY_INACTIVE })
      expect(reservations.inputs).toHaveLength(0)
    })

    it("requires permission", async () => {
      const so = await createDraft()
      overrides = { permissions: denyAll }
      expect(await make().confirm(actorId, orgId, so.id)).toMatchObject({ error: RoleErrorCode.ROLE_PERMISSION_DENIED })
    })
  })

  describe("close", () => {
    it("releases the reservation and cancels the undelivered quantity", async () => {
      const so = await createDraft({ lines: [line({ orderedQty: "10" })] })
      await make().confirm(actorId, orgId, so.id)
      repo.lines[0]!.deliveredBaseQty = "4"
      const res = await make().close(actorId, orgId, so.id, { reason: "Customer short" })
      expect(res.success && res.data.status).toBe("CLOSED")
      expect(repo.lines[0]).toMatchObject({ cancelledBaseQty: "6", reservedBaseQty: "0" })
      expect(reservations.releases).toEqual([so.id])
    })

    it("rejects drafts and already closed orders", async () => {
      const so = await createDraft()
      expect(await make().close(actorId, orgId, so.id, { reason: "x" })).toMatchObject({ error: Err.SALES_ORDER_NOT_OPEN })
      await make().confirm(actorId, orgId, so.id)
      await make().close(actorId, orgId, so.id, { reason: "x" })
      expect(await make().close(actorId, orgId, so.id, { reason: "x" })).toMatchObject({ error: Err.SALES_ORDER_ALREADY_CLOSED })
    })
  })

  describe("cancel", () => {
    it("cancels a draft without touching reservations", async () => {
      const so = await createDraft()
      const res = await make().cancel(actorId, orgId, so.id, {})
      expect(res.success && res.data.status).toBe("CANCELLED")
      expect(reservations.releases).toHaveLength(0)
    })

    it("cancels an untouched confirmed order and releases everything", async () => {
      const so = await createDraft({ lines: [line({ orderedQty: "5" }), line({ itemId: itemB, orderedQty: "3" })] })
      await make().confirm(actorId, orgId, so.id)
      await make().cancel(actorId, orgId, so.id, { reason: "Duplicate" })
      expect(reservations.releases).toEqual([so.id])
      expect(repo.lines.every((l) => l.reservedBaseQty === "0" && l.cancelledBaseQty === l.orderedBaseQty)).toBe(true)
    })

    it("refuses once something was delivered", async () => {
      const so = await createDraft()
      await make().confirm(actorId, orgId, so.id)
      repo.deliveredOrderIds.add(so.id)
      expect(await make().cancel(actorId, orgId, so.id, {})).toMatchObject({ error: Err.SALES_ORDER_HAS_FULFILLMENT })
    })
  })

  describe("preview and list", () => {
    it("previews the next number with the organization-local date", async () => {
      await createDraft()
      const res = await make().numberPreview(actorId, orgId)
      expect(res.success && res.data).toMatchObject({ number: "SO-000002", currency: "EGP" })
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

  describe("tax codes (tax module M1)", () => {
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
      expect(!res.success && res.error).toBe(Err.SALES_ORDER_TAX_CONFLICT)
    })

    it("maps a tax refusal and a missing tax module to SALES_ORDER_TAX_REJECTED", async () => {
      tax.failWith = "TAX_CODE_INACTIVE"
      const a = await make().create(actorId, orgId, input({ lines: [line({ taxCodeId: VAT })] }))
      expect(!a.success && a.error).toBe(Err.SALES_ORDER_TAX_REJECTED)
      overrides = {}
      const b = await make().create(actorId, orgId, input({ lines: [line({ taxCodeId: VAT })] }))
      expect(!b.success && b.error).toBe(Err.SALES_ORDER_TAX_REJECTED)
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

    it("rolls the reservation back when the tax calculation is refused at confirm", async () => {
      const po = await createDraft({ lines: [line({ taxCodeId: VAT })] })
      tax.failWith = "TAX_RATE_NOT_EFFECTIVE"
      const res = await make().confirm(actorId, orgId, po.id)
      expect(!res.success && res.error).toBe(Err.SALES_ORDER_TAX_REJECTED)
      expect(tax.written).toHaveLength(0)
    })

    it("writes no snapshot for an order without code lines", async () => {
      const po = await createDraft({ lines: [line({ taxRateBps: 1400 })] })
      await make().confirm(actorId, orgId, po.id)
      expect(tax.written).toHaveLength(0)
    })
  })

  describe("document tax status (#1390)", () => {
    it("records TAX_NOT_CONFIGURED on every line when the organization has no tax configuration", async () => {
      overrides = { taxClassification: { resolve: async () => ({ kind: "NOT_CONFIGURED" }) } }
      const po = await createDraft({ lines: [line(), line({ itemId: itemB })] })
      expect(po.lines.map((l) => l.documentTaxStatus)).toEqual(["TAX_NOT_CONFIGURED", "TAX_NOT_CONFIGURED"])
      // The order still proceeds: an unconfigured organization is a stated state, not a refusal.
      expect(po.status).toBe("DRAFT")
    })

    it("records TAX_RESOLVED on a line that carries a code in a configured organization", async () => {
      const tax = new FakeTax()
      // Test fixture only, not a statutory figure.
      tax.codes.set("aaaaaaaa-0000-4000-a000-000000000001", { behavior: "ADDED", bps: 1000 })
      overrides = {
        tax: tax as any,
        taxClassification: { resolve: async () => ({ kind: "TAXED", taxCodeId: null }) },
      }
      const po = await createDraft({ lines: [line({ taxCodeId: "aaaaaaaa-0000-4000-a000-000000000001" })] })
      expect(po.lines[0]).toMatchObject({ documentTaxStatus: "TAX_RESOLVED" })
    })

    it("never labels a no-code line TAX_NOT_CONFIGURED when the organization is configured", async () => {
      // The classifier answers per document, so a configured organization resolves the document even when this
      // particular line carries no code and no tax. What the line itself was taxed on is taxCodeId and
      // taxRateBps; the status must not pretend to answer that (#1396 is the per-line refusal, blocked on #801).
      overrides = { taxClassification: { resolve: async () => ({ kind: "TAXED", taxCodeId: null }) } }
      const po = await createDraft({ lines: [line({ taxCodeId: null, taxRateBps: 0 })] })
      expect(po.lines[0]).toMatchObject({ taxCodeId: null, taxAmount: "0", documentTaxStatus: "TAX_RESOLVED" })
      expect(po.lines[0]!.documentTaxStatus).not.toBe("TAX_NOT_CONFIGURED")
    })

    it("fails the order with the resolver's own code when the configuration is invalid", async () => {
      overrides = { taxClassification: { resolve: async () => ({ kind: "INVALID", code: "TAX_RULE_INVALID" }) } }
      const res = await make().create(actorId, orgId, input())
      expect(!res.success && res.error).toBe("TAX_RULE_INVALID")
    })

    it("fails with the class code when no tax class is mapped and the organization is configured", async () => {
      overrides = { taxClassification: { resolve: async () => ({ kind: "INVALID", code: "TAX_CLASS_UNRESOLVED" }) } }
      const res = await make().create(actorId, orgId, input())
      expect(!res.success && res.error).toBe("TAX_CLASS_UNRESOLVED")
    })

    it("asks the classifier once for the whole document, with every line's item (#1396, #1573)", async () => {
      const calls: string[][] = []
      overrides = {
        taxClassification: {
          resolveLines: async (_orgId: string, _taxDate: string, itemIds: readonly string[]) => {
            calls.push([...itemIds])
            return new Map(
              itemIds.map((id) => [id, { kind: "TAXED" as const, taxCodeId: null }] as const)
            )
          },
        },
      }
      const po = await createDraft({ lines: [line(), line({ itemId: itemB })] })
      // One call for the document, not one per line: that is what keeps the per-line answer free of extra
      // round trips on the path #1573 exists to shrink.
      expect(calls).toEqual([[itemA, itemB]])
      expect(po.lines.map((l) => l.documentTaxStatus)).toEqual(["TAX_RESOLVED", "TAX_RESOLVED"])
    })

    it("refuses the order when one line is unmapped while the organization is configured", async () => {
      // The document-level answer would have been TAXED for both lines; the per-line answer is what refuses the
      // unmapped one, which is the behaviour #1396 exists for.
      overrides = {
        taxClassification: {
          resolveLines: async (_orgId: string, _taxDate: string, itemIds: readonly string[]) =>
            new Map(
              itemIds.map((id) => [
                id,
                id === itemB
                  ? { kind: "INVALID" as const, code: "TAX_CLASS_UNRESOLVED" as const }
                  : { kind: "TAXED" as const, taxCodeId: null },
              ])
            ),
        },
      }
      const res = await make().create(actorId, orgId, input({ lines: [line(), line({ itemId: itemB })] }))
      expect(!res.success && res.error).toBe("TAX_CLASS_UNRESOLVED")
    })

    it("refuses the order instead of throwing when the classifier omits a line (#1396 review)", async () => {
      // The port is expected to answer for every item it is given; this pins the failure mode if it ever does
      // not, so a missing entry is a domain refusal and never a 500 out of create.
      overrides = {
        taxClassification: { resolveLines: async () => new Map() },
      }
      const res = await make().create(actorId, orgId, input())
      expect(!res.success && res.error).toBe(Err.SALES_ORDER_TAX_REJECTED)
    })

    it("a classification write never produces TAX_UNKNOWN", async () => {
      // TAX_UNKNOWN is history only: it marks rows that predate the column, where the stored evidence cannot say
      // which of the other two applied. The invariant is about the classification write, not about the column:
      // the classifier always answers TAXED or NOT_CONFIGURED, so an order line can never be stamped UNKNOWN. An
      // inheriting write is different - an invoice from a pre-migration order line carries UNKNOWN through, and
      // that is covered in the sales-invoice spec.
      for (const answer of [{ kind: "TAXED" as const, taxCodeId: null }, { kind: "NOT_CONFIGURED" as const }]) {
        overrides = { taxClassification: { resolve: async () => answer } }
        const po = await createDraft()
        for (const l of po.lines) {
          expect(TAX_WRITABLE_LINE_STATUSES).toContain(l.documentTaxStatus)
          expect(l.documentTaxStatus).not.toBe("TAX_UNKNOWN")
        }
      }
    })
  })
})
