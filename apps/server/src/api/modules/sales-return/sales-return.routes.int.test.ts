import { beforeAll, describe, expect, it } from "vitest"
import { and, asc, eq, isNull } from "drizzle-orm"
import {
  accountMappings,
  inventoryCostAllocations,
  inventoryCostLayers,
  inventoryItemBatches,
  inventoryItems,
  journalEntries,
  journalEntryLines,
  organizationUserRoles,
  organizationUsers,
  rolePermissions,
  roles,
  salesReturns,
  stockMovementLines,
  stockMovements,
  units,
  warehouseLocations,
} from "@avuny/db"
import {
  parsePermissionKey,
  RoleErrorCode,
  SalesReturnErrorCode as Code,
  type PermissionKey,
  type ReturnableDeliveryLinesResponse,
  type SalesReturnDto,
  type SalesReturnListResponse,
} from "@avuny/contracts"
import {
  createTestApp,
  createUser,
  createUserWithOrganization,
  expectFailure,
  expectOk,
  uniqueId,
  type TestApp,
  type TestOrganization,
  type TestUser,
} from "../../test-support/index.js"

/**
 * Sales return routes on a real database: phase 1 draft CRUD, the returnable-lines view, the caps and
 * batch rules at create time, the permission matrix, cost visibility and tenant isolation.
 * TEST-PLAN AC1, AC2, AC14, AC17.
 *
 * Not covered here, because the post route does not exist yet: AC18 (forced failures return generic
 * messages), AC3 to AC10 (the stock and journal side) and the post-time caps under a lock. P1-08 stays
 * open for them; see TEST-PLAN.
 *
 * Arrangement goes through the real API (sign-up, organization, catalog, confirmed order, posted
 * delivery). The only direct writes are the chart of accounts, which organization creation does not
 * seed and delivery posting needs for COGS, and the limited-permission members, which no endpoint
 * produces.
 */
describe("sales-return routes (integration)", { timeout: 120_000 }, () => {
  let t: TestApp
  let db: typeof import("../../db.js").db
  let accounting: ReturnType<typeof import("../accounting/index.js").getAccountingService>

  beforeAll(async () => {
    t = await createTestApp()
    db = (await import("../../db.js")).db
    accounting = (await import("../accounting/index.js")).getAccountingService()
  })

  const base = (orgId: string) => `/salesReturn/organizations/${orgId}/sales-returns`
  const returnableBase = (orgId: string, deliveryId: string) =>
    `/salesReturn/organizations/${orgId}/sales-deliveries/${deliveryId}/returnable-lines`
  const today = () => new Date().toISOString().slice(0, 10)

  interface Tenant {
    owner: TestUser
    org: TestOrganization
    itemId: string
    unitId: string
    warehouseId: string
    locationId: string
    deliveryId: string
    deliveryLineId: string
    /** Set only when the arrangement asked for a second item (#825). */
    secondItemId?: string
    secondDeliveryLineId?: string
  }

  /** A tenant with one item on hand at 40 minor, a customer and a posted delivery of 4. */
  async function arrange(
    opts: {
      batchTracked?: boolean
      stockCost?: string
      /** Opening batches in the order stock comes in, when a test needs its own shape. */
      batches?: { quantity: string; cost: string }[]
      /** What the delivery asks for. The default of four has to draw on both default batches. */
      orderQty?: string
      /** A second batch-tracked item on the same order and delivery, for cross-item attribution (#825). */
      twoItems?: boolean
    } = {}
  ): Promise<Tenant> {
    const { owner, org } = await createUserWithOrganization(t.app)
    // Delivery posting writes COGS journals. Organization creation seeds inventory defaults, not the ledger.
    const chart = await db.transaction((tx) => accounting.initializeChartOfAccounts(org.id, tx))
    if (!chart.success) throw new Error(`chart of accounts failed: ${JSON.stringify(chart)}`)

    const [bin] = await db
      .select({ id: warehouseLocations.id, warehouseId: warehouseLocations.warehouseId })
      .from(warehouseLocations)
      .where(
        and(
          eq(warehouseLocations.orgId, org.id),
          eq(warehouseLocations.isStockable, true),
          isNull(warehouseLocations.systemRole)
        )
      )
      .limit(1)
    if (!bin) throw new Error("the new organization has no stockable location")
    const [unit] = await db.select({ id: units.id }).from(units).where(isNull(units.orgId)).limit(1)
    if (!unit) throw new Error("no seeded unit")

    const tag = uniqueId()
    const category = expectOk(
      await owner.api.post<{ id: string }>(`/itemCategory/organizations/${org.id}/item-categories`, {
        json: { name: `Returns ${tag}` },
      }),
      201
    )
    // A batch tracked item gets two batches of three, so a delivery of four has to be issued from both
    // and a return line has to name the one it came from (AC14).
    // `stockCost` is the value the stock comes in at, which is what a return inherits. "0" is deliberate:
    // an explicit zero opening cost writes a zero-cost layer, and a zero-cost delivery is AC15.
    const unitCost = opts.stockCost ?? "40"
    const openingStock = opts.batchTracked
      ? {
          lines: (opts.batches ?? [
            { quantity: "3", cost: unitCost },
            { quantity: "3", cost: unitCost },
          ]).map((b, i) => ({
            locationId: bin.id,
            quantity: b.quantity,
            cost: b.cost,
            batch: { number: `B${i + 1}-${tag}` },
          })),
        }
      : { lines: [{ locationId: bin.id, quantity: "50", cost: unitCost }] }
    const item = expectOk(
      await owner.api.post<{ id: string }>(`/item/organizations/${org.id}/items`, {
        json: {
          name: `Returned widget ${tag}`,
          categoryId: category.id,
          baseUnitId: unit.id,
          sellingPrice: "100",
          costPrice: "40",
          canAssembled: false,
          isReturnable: true,
          isInventoryTracked: true,
          ...(opts.batchTracked ? { isBatchTracked: true } : {}),
          isExpiryTracked: false,
          inventoryValuationMethod: "fifo",
          allowNegativeStock: false,
          openingStock,
        },
      }),
      201
    )
    // A second item, so a delivery carries movement lines of two items and attribution has to tell
    // them apart (#825). Its batches are numbered apart from the first item's, so a batch number says
    // which item it belongs to.
    const secondItem = opts.twoItems
      ? expectOk(
          await owner.api.post<{ id: string }>(`/item/organizations/${org.id}/items`, {
            json: {
              name: `Returned gadget ${tag}`,
              categoryId: category.id,
              baseUnitId: unit.id,
              sellingPrice: "100",
              costPrice: "40",
              canAssembled: false,
              isReturnable: true,
              isInventoryTracked: true,
              isBatchTracked: true,
              isExpiryTracked: false,
              inventoryValuationMethod: "fifo",
              allowNegativeStock: false,
              openingStock: {
                lines: [
                  { locationId: bin.id, quantity: "3", cost: unitCost, batch: { number: `C1-${tag}` } },
                  { locationId: bin.id, quantity: "3", cost: unitCost, batch: { number: `C2-${tag}` } },
                ],
              },
            },
          }),
          201
        )
      : null
    const customer = expectOk(
      await owner.api.post<{ id: string }>(`/party/organizations/${org.id}/parties`, {
        json: { roles: ["CUSTOMER"], partyType: "ORGANIZATION", displayName: `Customer ${tag}` },
      }),
      201
    )
    const order = expectOk(
      await owner.api.post<{ id: string; lines: { id: string }[] }>(
        `/salesOrder/organizations/${org.id}/sales-orders`,
        {
          json: {
            partyId: customer.id,
            orderDate: today(),
            warehouseId: bin.warehouseId,
            lines: [
              {
                itemId: item.id,
                locationId: bin.id,
                unitId: unit.id,
                orderedQty: opts.orderQty ?? "4",
                unitPrice: "10000",
              },
              ...(secondItem
                ? [
                    {
                      itemId: secondItem.id,
                      locationId: bin.id,
                      unitId: unit.id,
                      orderedQty: opts.orderQty ?? "4",
                      unitPrice: "10000",
                    },
                  ]
                : []),
            ],
          },
        }
      ),
      201
    )
    expectOk(await owner.api.post(`/salesOrder/organizations/${org.id}/sales-orders/${order.id}/confirm`), 200)
    const delivery = expectOk(
      await owner.api.post<{ id: string; lines: { id: string }[] }>(
        `/salesDelivery/organizations/${org.id}/sales-orders/${order.id}/deliveries`,
        {
          json: {
            deliveryDate: today(),
            lines: order.lines.map((l) => ({ salesOrderLineId: l.id, quantity: opts.orderQty ?? "4" })),
          },
        }
      ),
      201
    )
    expectOk(
      await owner.api.post(`/salesDelivery/organizations/${org.id}/sales-deliveries/${delivery.id}/post`),
      200
    )
    const issuedView = expectOk(
      await owner.api.get<ReturnableDeliveryLinesResponse>(returnableBase(org.id, delivery.id)),
      200
    )
    // Slice order is not part of the contract: the reservation allocations of one transaction share a
    // created_at, so their relative order is arbitrary. Name the largest slice, so a test that returns
    // several units is never refused against a one-unit slice by luck of the draw.
    const slices = issuedView.lines.find((l) => l.salesDeliveryLineId === delivery.lines[0]!.id)?.allocations ?? []
    const allocation = [...slices].sort((x, y) => Number(y.issuedBaseQty) - Number(x.issuedBaseQty))[0]
    if (!allocation) throw new Error("the posted delivery line reports no allocation")
    issuedByLine.set(delivery.lines[0]!.id, allocation.stockMovementLineId)

    return {
      owner,
      org,
      itemId: item.id,
      unitId: unit.id,
      warehouseId: bin.warehouseId,
      locationId: bin.id,
      deliveryId: delivery.id,
      deliveryLineId: delivery.lines[0]!.id,
      secondItemId: secondItem?.id,
      secondDeliveryLineId: delivery.lines[1]?.id,
    }
  }

  /** One more order and a delivery left in draft, for the "not posted yet" rule. */
  async function draftDelivery(tn: Tenant): Promise<{ deliveryId: string; lineId: string }> {
    const customer = expectOk(
      await tn.owner.api.post<{ id: string }>(`/party/organizations/${tn.org.id}/parties`, {
        json: { roles: ["CUSTOMER"], partyType: "ORGANIZATION", displayName: `Draft customer ${uniqueId()}` },
      }),
      201
    )
    const order = expectOk(
      await tn.owner.api.post<{ id: string; lines: { id: string }[] }>(
        `/salesOrder/organizations/${tn.org.id}/sales-orders`,
        {
          json: {
            partyId: customer.id,
            orderDate: today(),
            warehouseId: tn.warehouseId,
            lines: [
              {
                itemId: tn.itemId,
                locationId: tn.locationId,
                unitId: tn.unitId,
                orderedQty: "1",
                unitPrice: "10000",
              },
            ],
          },
        }
      ),
      201
    )
    expectOk(await tn.owner.api.post(`/salesOrder/organizations/${tn.org.id}/sales-orders/${order.id}/confirm`), 200)
    const delivery = expectOk(
      await tn.owner.api.post<{ id: string; lines: { id: string }[] }>(
        `/salesDelivery/organizations/${tn.org.id}/sales-orders/${order.id}/deliveries`,
        { json: { deliveryDate: today(), lines: [{ salesOrderLineId: order.lines[0]!.id, quantity: "1" }] } }
      ),
      201
    )
    return { deliveryId: delivery.id, lineId: delivery.lines[0]!.id }
  }

  /**
   * The outbound allocation each delivery line can give back: one movement line, one batch slice (Q8). Every
   * return line names one. arrange() records the first allocation here so the tests that are not about
   * allocations stay readable; a test that is about the rule overrides stockMovementLineId itself.
   */
  const issuedByLine = new Map<string, string>()
  const lineInput = (salesDeliveryLineId: string, over: Record<string, unknown> = {}) => ({
    salesDeliveryLineId,
    quantity: "1",
    condition: "RESTOCK" as const,
    reasonCode: "DEFECTIVE" as const,
    ...(issuedByLine.has(salesDeliveryLineId) ? { stockMovementLineId: issuedByLine.get(salesDeliveryLineId) } : {}),
    ...over,
  })
  const returnBody = (salesDeliveryId: string, lines: Record<string, unknown>[], over: Record<string, unknown> = {}) => ({
    salesDeliveryId,
    returnDate: today(),
    lines,
    ...over,
  })

  /** A signed-in managed member whose only permissions are the given keys. */
  async function memberWithPermissions(orgId: string, keys: PermissionKey[]): Promise<TestUser> {
    const user = await createUser(t.app)
    const [member] = await db
      .insert(organizationUsers)
      .values({ orgId, userId: user.id, type: "managed", username: `m${uniqueId()}` })
      .returning()
    const [role] = await db.insert(roles).values({ orgId, name: `Test ${uniqueId()}` }).returning()
    if (keys.length) {
      await db.insert(rolePermissions).values(
        keys.map((key) => ({
          roleId: role!.id,
          effect: "allow" as const,
          ...parsePermissionKey(key),
        })) as never
      )
    }
    await db
      .insert(organizationUserRoles)
      .values({ orgId, orgUserId: member!.id, roleId: role!.id })
    return user
  }

  /** What the tenant's item is on hand for, at the location the delivery left from. */
  async function onHand(tn: Tenant) {
    const [row] = await db
      .select({ qty: inventoryItems.onHandQty })
      .from(inventoryItems)
      .where(
        and(
          eq(inventoryItems.orgId, tn.org.id),
          eq(inventoryItems.itemId, tn.itemId),
          eq(inventoryItems.locationId, tn.locationId)
        )
      )
    return Number(row?.qty ?? 0)
  }

  describe("authentication", () => {
    it("rejects every route without a token", async () => {
      const tn = await arrange()
      const id = "00000000-0000-0000-0000-000000000000"
      expectFailure(await t.anonymous.get(base(tn.org.id)), 401)
      expectFailure(await t.anonymous.post(base(tn.org.id), { json: {} }), 401)
      expectFailure(await t.anonymous.get(`${base(tn.org.id)}/${id}`), 401)
      expectFailure(await t.anonymous.patch(`${base(tn.org.id)}/${id}`, { json: { notes: "x" } }), 401)
      expectFailure(await t.anonymous.delete(`${base(tn.org.id)}/${id}`), 401)
      expectFailure(await t.anonymous.get(returnableBase(tn.org.id, tn.deliveryId)), 401)
    })
  })

  describe("lifecycle (AC1)", () => {
    it("creates, reads, lists, edits and deletes a draft", async () => {
      const tn = await arrange()

      const created = expectOk(
        await tn.owner.api.post<SalesReturnDto>(base(tn.org.id), {
          json: returnBody(tn.deliveryId, [lineInput(tn.deliveryLineId)]),
        }),
        201
      )
      expect(created.number).toMatch(/^SR-\d{6,}$/)
      expect(created.status).toBe("DRAFT")
      expect(created.salesDeliveryId).toBe(tn.deliveryId)
      expect(created.lines).toHaveLength(1)
      expect(created.lines[0]).toMatchObject({
        salesDeliveryLineId: tn.deliveryLineId,
        condition: "RESTOCK",
        reasonCode: "DEFECTIVE",
      })
      // Quantities come back as the stored six-decimal text, as every module returns them; compare by value.
      expect(Number(created.lines[0]!.quantity)).toBe(1)
      expect(Number(created.lines[0]!.baseQuantity)).toBe(1)
      // A draft has no stock, no journal and no posted stamp yet.
      expect(created.stockMovementId).toBeNull()
      expect(created.journalEntryId).toBeNull()
      expect(created.postedAt).toBeNull()

      const fetched = expectOk(await tn.owner.api.get<SalesReturnDto>(`${base(tn.org.id)}/${created.id}`), 200)
      expect(fetched.id).toBe(created.id)

      const list = expectOk(await tn.owner.api.get<SalesReturnListResponse>(base(tn.org.id)), 200)
      expect(list.items.map((r) => r.id)).toContain(created.id)
      expect(list.total).toBeGreaterThanOrEqual(1)

      const updated = expectOk(
        await tn.owner.api.patch<SalesReturnDto>(`${base(tn.org.id)}/${created.id}`, {
          json: { notes: "box was opened", lines: [lineInput(tn.deliveryLineId, { quantity: "2" })] },
        }),
        200
      )
      expect(updated.notes).toBe("box was opened")
      expect(Number(updated.lines[0]!.quantity)).toBe(2)

      expectOk(await tn.owner.api.delete(`${base(tn.org.id)}/${created.id}`), 200)
      expectFailure(await tn.owner.api.get(`${base(tn.org.id)}/${created.id}`), 404, Code.SALES_RETURN_NOT_FOUND)
    })

    it("numbers per organization and gives two concurrent creates two numbers", async () => {
      const tn = await arrange()
      const [first, second] = await Promise.all([
        tn.owner.api.post<SalesReturnDto>(base(tn.org.id), {
          json: returnBody(tn.deliveryId, [lineInput(tn.deliveryLineId)]),
        }),
        tn.owner.api.post<SalesReturnDto>(base(tn.org.id), {
          json: returnBody(tn.deliveryId, [lineInput(tn.deliveryLineId)]),
        }),
      ])
      const a = expectOk(first, 201)
      const b = expectOk(second, 201)
      expect(a.number).not.toBe(b.number)

      // A second organization starts its own sequence.
      const other = await arrange()
      const c = expectOk(
        await other.owner.api.post<SalesReturnDto>(base(other.org.id), {
          json: returnBody(other.deliveryId, [lineInput(other.deliveryLineId)]),
        }),
        201
      )
      expect(c.number).toBe("SR-000001")
    })

    it("pages the list and filters it by status and delivery", async () => {
      const tn = await arrange()
      const created = expectOk(
        await tn.owner.api.post<SalesReturnDto>(base(tn.org.id), {
          json: returnBody(tn.deliveryId, [lineInput(tn.deliveryLineId)]),
        }),
        201
      )

      const page = expectOk(
        await tn.owner.api.get<SalesReturnListResponse>(base(tn.org.id), { query: { page: 1, pageSize: 1 } }),
        200
      )
      expect(page).toMatchObject({ page: 1, pageSize: 1 })
      expect(page.items).toHaveLength(1)

      const drafts = expectOk(
        await tn.owner.api.get<SalesReturnListResponse>(base(tn.org.id), { query: { status: "DRAFT" } }),
        200
      )
      expect(drafts.items.map((r) => r.id)).toContain(created.id)

      const posted = expectOk(
        await tn.owner.api.get<SalesReturnListResponse>(base(tn.org.id), { query: { status: "POSTED" } }),
        200
      )
      expect(posted.items.map((r) => r.id)).not.toContain(created.id)

      const byDelivery = expectOk(
        await tn.owner.api.get<SalesReturnListResponse>(base(tn.org.id), {
          query: { salesDeliveryId: tn.deliveryId },
        }),
        200
      )
      expect(byDelivery.items.map((r) => r.id)).toContain(created.id)

      // The page cap belongs to the contract, so the route cannot be asked for an unbounded page.
      expectFailure(await tn.owner.api.get(base(tn.org.id), { query: { pageSize: 201 } }), 422, "VALIDATION_ERROR")
    })
  })

  describe("validation", () => {
    it("refuses a body the contract does not accept", async () => {
      const tn = await arrange()
      expectFailure(await tn.owner.api.post(base(tn.org.id), { json: {} }), 422, "VALIDATION_ERROR")
      expectFailure(
        await tn.owner.api.post(base(tn.org.id), {
          json: returnBody(tn.deliveryId, []),
        }),
        422,
        "VALIDATION_ERROR"
      )
      expectFailure(
        await tn.owner.api.post(base(tn.org.id), {
          json: returnBody(tn.deliveryId, [lineInput(tn.deliveryLineId, { quantity: "0" })]),
        }),
        422,
        "VALIDATION_ERROR"
      )
      // A written-off line has no destination, and the schema refuses one before the service sees it.
      expectFailure(
        await tn.owner.api.post(base(tn.org.id), {
          json: returnBody(tn.deliveryId, [
            lineInput(tn.deliveryLineId, { condition: "WRITE_OFF", locationId: tn.locationId }),
          ]),
        }),
        422,
        "VALIDATION_ERROR"
      )
      // An empty update is not an update.
      expectFailure(
        await tn.owner.api.patch(`${base(tn.org.id)}/00000000-0000-0000-0000-000000000000`, { json: {} }),
        422,
        "VALIDATION_ERROR"
      )
    })
  })

  describe("create-time rules (AC2, AC14)", () => {
    it("refuses an unknown delivery and a delivery that is not posted", async () => {
      const tn = await arrange()
      expectFailure(
        await tn.owner.api.post(base(tn.org.id), {
          json: returnBody("00000000-0000-0000-0000-000000000000", [lineInput(tn.deliveryLineId)]),
        }),
        404,
        Code.SALES_RETURN_DELIVERY_NOT_FOUND
      )
      const draft = await draftDelivery(tn)
      expectFailure(
        await tn.owner.api.post(base(tn.org.id), {
          json: returnBody(draft.deliveryId, [lineInput(draft.lineId)]),
        }),
        409,
        Code.SALES_RETURN_DELIVERY_NOT_POSTED
      )
      // The returnable view refuses the same delivery for the same reason.
      expectFailure(
        await tn.owner.api.get(returnableBase(tn.org.id, draft.deliveryId)),
        409,
        Code.SALES_RETURN_DELIVERY_NOT_POSTED
      )
    })

    it("refuses a line off the delivery, a duplicate line and a date before the delivery", async () => {
      const tn = await arrange()
      expectFailure(
        await tn.owner.api.post(base(tn.org.id), {
          json: returnBody(tn.deliveryId, [lineInput("00000000-0000-0000-0000-000000000000")]),
        }),
        422,
        Code.SALES_RETURN_LINE_NOT_ON_DELIVERY
      )
      expectFailure(
        await tn.owner.api.post(base(tn.org.id), {
          json: returnBody(tn.deliveryId, [lineInput(tn.deliveryLineId), lineInput(tn.deliveryLineId)]),
        }),
        422,
        Code.SALES_RETURN_DUPLICATE_LINES
      )
      expectFailure(
        await tn.owner.api.post(base(tn.org.id), {
          json: returnBody(tn.deliveryId, [lineInput(tn.deliveryLineId)], { returnDate: "2020-01-01" }),
        }),
        422,
        Code.SALES_RETURN_DATE_BEFORE_DELIVERY
      )
      // The same line, batch and condition twice is only a duplicate within one return; a second draft
      // may name the same line again (the cap is a post-time lock, not a create-time reservation).
      expectOk(
        await tn.owner.api.post(base(tn.org.id), {
          json: returnBody(tn.deliveryId, [lineInput(tn.deliveryLineId)]),
        }),
        201
      )
    })

    it("refuses more than the delivery line can still return and accepts exactly what is left", async () => {
      const tn = await arrange()
      // The delivery of four came from slices of three and one, so five units fail on the slice the line names
      // before they fail on the line itself: the allocation cap is the narrower one (Q8).
      expectFailure(
        await tn.owner.api.post(base(tn.org.id), {
          json: returnBody(tn.deliveryId, [lineInput(tn.deliveryLineId, { quantity: "5" })]),
        }),
        409,
        Code.SALES_RETURN_EXCEEDS_ALLOCATION
      )
      const created = expectOk(
        await tn.owner.api.post<SalesReturnDto>(base(tn.org.id), {
          json: returnBody(tn.deliveryId, [lineInput(tn.deliveryLineId, { quantity: "4" })]),
        }),
        201
      )
      // The line is fully covered by a draft now; the returnable view still reports what is delivered,
      // because only posted returns consume the cap.
      const lines = expectOk(
        await tn.owner.api.get<ReturnableDeliveryLinesResponse>(returnableBase(tn.org.id, tn.deliveryId)),
        200
      ).lines
      // The stored quantities carry six decimals and the contract's arithmetic trims them, so compare by value.
      expect(Number(lines[0]!.deliveredBaseQty)).toBe(4)
      expect(Number(lines[0]!.returnedBaseQty)).toBe(0)
      expect(Number(lines[0]!.returnableBaseQty)).toBe(4)
      expect(Number(created.lines[0]!.baseQuantity)).toBe(4)
    })

    it("reports what each line was issued from, and where the goods go back (AC14)", async () => {
      const tn = await arrange({ batchTracked: true })
      const lines = expectOk(
        await tn.owner.api.get<ReturnableDeliveryLinesResponse>(returnableBase(tn.org.id, tn.deliveryId)),
        200
      ).lines
      expect(lines).toHaveLength(1)
      expect(Number(lines[0]!.deliveredBaseQty)).toBe(4)
      expect(Number(lines[0]!.returnedBaseQty)).toBe(0)
      expect(Number(lines[0]!.returnableBaseQty)).toBe(4)
      expect(lines[0]).toMatchObject({
        defaultWarehouseId: tn.warehouseId,
        defaultLocationId: tn.locationId,
      })
      // The delivery of four had to come from both batches of three, and each slice is its own allocation.
      expect(lines[0]!.batches).toHaveLength(2)
      expect(lines[0]!.allocations).toHaveLength(2)
      // Two slices, one per batch; which batch FEFO took first is the fixture's business, the split is not.
      expect(lines[0]!.allocations.map((a) => Number(a.issuedBaseQty)).sort((x, y) => x - y)).toEqual([1, 3])
      expect(Number(lines[0]!.batches[0]!.issuedBaseQty)).toBeGreaterThan(0)
      expect(Number(lines[0]!.batches[1]!.issuedBaseQty)).toBeGreaterThan(0)
    })

    it("attributes each item its own batches, and reports stored quantities (#825)", async () => {
      const tn = await arrange({ batchTracked: true, twoItems: true })
      const lines = expectOk(
        await tn.owner.api.get<ReturnableDeliveryLinesResponse>(returnableBase(tn.org.id, tn.deliveryId)),
        200
      ).lines
      expect(lines).toHaveLength(2)
      const first = lines.find((l) => l.salesDeliveryLineId === tn.deliveryLineId)
      const second = lines.find((l) => l.salesDeliveryLineId === tn.secondDeliveryLineId)
      expect(first).toBeTruthy()
      expect(second).toBeTruthy()
      // The bug named the other item's batch on a line, because one cursor walked the whole delivery's
      // movement. Each line may only ever name batches of its own item.
      expect(first!.batches.map((b) => b.batchNumber ?? "")).not.toHaveLength(0)
      expect(second!.batches.map((b) => b.batchNumber ?? "")).not.toHaveLength(0)
      for (const batch of first!.batches) expect(batch.batchNumber).toMatch(/^B/)
      for (const batch of second!.batches) expect(batch.batchNumber).toMatch(/^C/)
      for (const allocation of first!.allocations) expect(allocation.batchNumber ?? "").toMatch(/^B/)
      for (const allocation of second!.allocations) expect(allocation.batchNumber ?? "").toMatch(/^C/)

      // Every quantity the view reports is in the stored six-decimal shape the rest of the API uses.
      const stored = /^\d+\.\d{6}$/
      for (const line of lines) {
        expect(line.deliveredBaseQty).toMatch(stored)
        expect(line.returnedBaseQty).toMatch(stored)
        expect(line.returnableBaseQty).toMatch(stored)
        for (const batch of line.batches) expect(batch.issuedBaseQty).toMatch(stored)
        for (const allocation of line.allocations) {
          expect(allocation.issuedBaseQty).toMatch(stored)
          expect(allocation.returnedBaseQty).toMatch(stored)
          expect(allocation.returnableBaseQty).toMatch(stored)
        }
      }
    })

    it("refuses an allocation the delivery line did not issue, and needs one named (Q8)", async () => {
      const tn = await arrange({ batchTracked: true })
      expectFailure(
        await tn.owner.api.post(base(tn.org.id), {
          json: returnBody(tn.deliveryId, [
            lineInput(tn.deliveryLineId, { stockMovementLineId: "00000000-0000-0000-0000-000000000000" }),
          ]),
        }),
        422,
        Code.SALES_RETURN_ALLOCATION_NOT_ON_DELIVERY
      )
      // No allocation named at all: lineInput would fill in the issued one, so it is stripped here.
      expectFailure(
        await tn.owner.api.post(base(tn.org.id), {
          json: returnBody(tn.deliveryId, [lineInput(tn.deliveryLineId, { stockMovementLineId: undefined })]),
        }),
        422,
        Code.SALES_RETURN_ALLOCATION_NOT_ON_DELIVERY
      )
      // The second slice is a different allocation with its own batch: naming it returns from that batch.
      const allocations = expectOk(
        await tn.owner.api.get<ReturnableDeliveryLinesResponse>(returnableBase(tn.org.id, tn.deliveryId)),
        200
      ).lines[0]!.allocations
      expect(allocations).toHaveLength(2)
      const created = expectOk(
        await tn.owner.api.post<SalesReturnDto>(base(tn.org.id), {
          json: returnBody(tn.deliveryId, [
            lineInput(tn.deliveryLineId, { stockMovementLineId: allocations[1]!.stockMovementLineId }),
          ]),
        }),
        201
      )
      expect(created.lines[0]!.stockMovementLineId).toBe(allocations[1]!.stockMovementLineId)
      expect(created.lines[0]!.batchId).toBe(allocations[1]!.batchId)
    })

    it("refuses a delivery posted before allocations were tracked, and writes nothing", async () => {
      const tn = await arrange()
      // A delivery from before this feature: its outbound movement lines name no delivery line, so there is
      // no allocation to give back. Nothing may be guessed from the batch, the position or the item.
      const [movement] = await db
        .select({ id: stockMovements.id })
        .from(stockMovements)
        .where(and(eq(stockMovements.orgId, tn.org.id), eq(stockMovements.sourceId, tn.deliveryId)))
        .limit(1)
      if (!movement) throw new Error("the delivery wrote no movement")
      await db
        .update(stockMovementLines)
        .set({ sourceLineId: null })
        .where(and(eq(stockMovementLines.orgId, tn.org.id), eq(stockMovementLines.movementId, movement.id)))

      const view = expectOk(
        await tn.owner.api.get<ReturnableDeliveryLinesResponse>(returnableBase(tn.org.id, tn.deliveryId)),
        200
      )
      expect(view.lines.find((l) => l.salesDeliveryLineId === tn.deliveryLineId)!.allocations).toHaveLength(0)

      const stockBefore = await onHand(tn)
      const movementsBefore = await db
        .select({ id: stockMovements.id })
        .from(stockMovements)
        .where(eq(stockMovements.orgId, tn.org.id))
      const layersBefore = await db
        .select({ id: inventoryCostLayers.id })
        .from(inventoryCostLayers)
        .where(eq(inventoryCostLayers.orgId, tn.org.id))

      expectFailure(
        await tn.owner.api.post(base(tn.org.id), {
          json: returnBody(tn.deliveryId, [lineInput(tn.deliveryLineId, { quantity: "1" })]),
        }),
        409,
        Code.SALES_RETURN_ALLOCATION_UNAVAILABLE
      )

      // Nothing was written: no draft, no movement, no layer, and the stock is where it was.
      const rows = await db.select({ id: salesReturns.id }).from(salesReturns).where(eq(salesReturns.orgId, tn.org.id))
      expect(rows).toHaveLength(0)
      const movementsAfter = await db
        .select({ id: stockMovements.id })
        .from(stockMovements)
        .where(eq(stockMovements.orgId, tn.org.id))
      const layersAfter = await db
        .select({ id: inventoryCostLayers.id })
        .from(inventoryCostLayers)
        .where(eq(inventoryCostLayers.orgId, tn.org.id))
      expect(movementsAfter).toHaveLength(movementsBefore.length)
      expect(layersAfter).toHaveLength(layersBefore.length)
      expect(await onHand(tn)).toBe(stockBefore)
    })

    it("puts a restock line back where the delivery took it from, and refuses a location that cannot hold stock", async () => {
      const tn = await arrange()
      const created = expectOk(
        await tn.owner.api.post<SalesReturnDto>(base(tn.org.id), {
          json: returnBody(tn.deliveryId, [lineInput(tn.deliveryLineId)]),
        }),
        201
      )
      // R9: a restock line without a destination takes the delivery line's own location.
      expect(created.lines[0]).toMatchObject({
        warehouseId: tn.warehouseId,
        locationId: tn.locationId,
        condition: "RESTOCK",
      })
      expectFailure(
        await tn.owner.api.post(base(tn.org.id), {
          json: returnBody(tn.deliveryId, [
            lineInput(tn.deliveryLineId, { locationId: "00000000-0000-0000-0000-000000000000" }),
          ]),
        }),
        422,
        Code.SALES_RETURN_LOCATION_INVALID
      )
    })
  })

  describe("permission matrix (AC17)", () => {
    it("refuses a signed-in user who is not in the organization", async () => {
      const tn = await arrange()
      const outsider = await createUser(t.app)
      await createUserWithOrganization(t.app) // the outsider owns another organization, not this one
      expectFailure(await outsider.api.get(base(tn.org.id)), 403, RoleErrorCode.ROLE_PERMISSION_DENIED)
      expectFailure(
        await outsider.api.post(base(tn.org.id), { json: returnBody(tn.deliveryId, [lineInput(tn.deliveryLineId)]) }),
        403,
        RoleErrorCode.ROLE_PERMISSION_DENIED
      )
      expectFailure(
        await outsider.api.get(`${base(tn.org.id)}/00000000-0000-0000-0000-000000000000`),
        403,
        RoleErrorCode.ROLE_PERMISSION_DENIED
      )
      expectFailure(
        await outsider.api.get(returnableBase(tn.org.id, tn.deliveryId)),
        403,
        RoleErrorCode.ROLE_PERMISSION_DENIED
      )
    })

    it("lets a reader read and refuses every write without its own key", async () => {
      const tn = await arrange()
      const created = expectOk(
        await tn.owner.api.post<SalesReturnDto>(base(tn.org.id), {
          json: returnBody(tn.deliveryId, [lineInput(tn.deliveryLineId)]),
        }),
        201
      )
      const reader = await memberWithPermissions(tn.org.id, ["read:sales-return"])

      const list = expectOk(await reader.api.get<SalesReturnListResponse>(base(tn.org.id)), 200)
      expect(list.items.map((r) => r.id)).toContain(created.id)
      expectOk(await reader.api.get<SalesReturnDto>(`${base(tn.org.id)}/${created.id}`), 200)
      expectOk(await reader.api.get(returnableBase(tn.org.id, tn.deliveryId)), 200)

      expectFailure(
        await reader.api.post(base(tn.org.id), {
          json: returnBody(tn.deliveryId, [lineInput(tn.deliveryLineId)]),
        }),
        403,
        RoleErrorCode.ROLE_PERMISSION_DENIED
      )
      expectFailure(
        await reader.api.patch(`${base(tn.org.id)}/${created.id}`, { json: { notes: "nope" } }),
        403,
        RoleErrorCode.ROLE_PERMISSION_DENIED
      )
      expectFailure(
        await reader.api.delete(`${base(tn.org.id)}/${created.id}`),
        403,
        RoleErrorCode.ROLE_PERMISSION_DENIED
      )
    })

    it("refuses a member with no permissions at all", async () => {
      const tn = await arrange()
      const created = expectOk(
        await tn.owner.api.post<SalesReturnDto>(base(tn.org.id), {
          json: returnBody(tn.deliveryId, [lineInput(tn.deliveryLineId)]),
        }),
        201
      )
      const nobody = await memberWithPermissions(tn.org.id, [])
      for (const call of [
        () => nobody.api.get(base(tn.org.id)),
        () => nobody.api.get(`${base(tn.org.id)}/${created.id}`),
        () => nobody.api.get(returnableBase(tn.org.id, tn.deliveryId)),
        () =>
          nobody.api.post(base(tn.org.id), {
            json: returnBody(tn.deliveryId, [lineInput(tn.deliveryLineId)]),
          }),
        () => nobody.api.patch(`${base(tn.org.id)}/${created.id}`, { json: { notes: "nope" } }),
        () => nobody.api.delete(`${base(tn.org.id)}/${created.id}`),
      ]) {
        expectFailure(await call(), 403, RoleErrorCode.ROLE_PERMISSION_DENIED)
      }
    })

  })

    it("hides the inherited cost from a reader without read:inventory-costing (R38)", async () => {
      const tn = await arrange()
      const created = expectOk(
        await tn.owner.api.post<SalesReturnDto>(base(tn.org.id), {
          json: returnBody(tn.deliveryId, [lineInput(tn.deliveryLineId)]),
        }),
        201
      )
      const reader = await memberWithPermissions(tn.org.id, ["read:sales-return"])
      const costing = await memberWithPermissions(tn.org.id, ["read:sales-return", "read:inventory-costing"])

      // Absent, not "0": a hidden cost must not read as a real zero.
      const hidden = expectOk(await reader.api.get<SalesReturnDto>(`${base(tn.org.id)}/${created.id}`), 200)
      expect(hidden).not.toHaveProperty("totalCost")
      expect(hidden.lines[0]).not.toHaveProperty("costAmount")
      expect(hidden.number).toBe(created.number)

      const shown = expectOk(await costing.api.get<SalesReturnDto>(`${base(tn.org.id)}/${created.id}`), 200)
      expect(shown).toHaveProperty("totalCost")
      expect(shown.lines[0]).toHaveProperty("costAmount")

      const list = expectOk(await reader.api.get<SalesReturnListResponse>(base(tn.org.id)), 200)
      expect(list.items.find((r) => r.id === created.id)).not.toHaveProperty("totalCost")
    })

  describe("tenant isolation", () => {
    it("cannot read or edit another organization's return", async () => {
      const first = await arrange()
      const created = expectOk(
        await first.owner.api.post<SalesReturnDto>(base(first.org.id), {
          json: returnBody(first.deliveryId, [lineInput(first.deliveryLineId)]),
        }),
        201
      )
      const second = await arrange()

      // The path names the second organization and the id belongs to the first, so the row is not there.
      expectFailure(
        await second.owner.api.get(`${base(second.org.id)}/${created.id}`),
        404,
        Code.SALES_RETURN_NOT_FOUND
      )
      expectFailure(
        await second.owner.api.patch(`${base(second.org.id)}/${created.id}`, { json: { notes: "x" } }),
        404,
        Code.SALES_RETURN_NOT_FOUND
      )
      expectFailure(
        await second.owner.api.delete(`${base(second.org.id)}/${created.id}`),
        404,
        Code.SALES_RETURN_NOT_FOUND
      )

      const list = expectOk(await second.owner.api.get<SalesReturnListResponse>(base(second.org.id)), 200)
      expect(list.items.map((r) => r.id)).not.toContain(created.id)

      // The other organization's delivery cannot be reached for a return either.
      expectFailure(
        await second.owner.api.get(returnableBase(second.org.id, first.deliveryId)),
        404,
        Code.SALES_RETURN_DELIVERY_NOT_FOUND
      )
    })
  })

  describe("posting and reversal (AC3 to AC10, AC15, AC20, AC21)", () => {
    /** The movement a posted return wrote, with its lines. */
    async function movementOf(orgId: string, returnId: string) {
      const [row] = await db
        .select({ id: stockMovements.id, sourceType: stockMovements.sourceType })
        .from(stockMovements)
        .where(and(eq(stockMovements.orgId, orgId), eq(stockMovements.sourceId, returnId)))
        .limit(1)
      if (!row) return null
      const lines = await db
        .select({
          id: stockMovementLines.id,
          sourceLineId: stockMovementLines.sourceLineId,
          batchId: stockMovementLines.batchId,
          quantity: stockMovementLines.quantity,
        })
        .from(stockMovementLines)
        .where(and(eq(stockMovementLines.orgId, orgId), eq(stockMovementLines.movementId, row.id)))
      return { ...row, lines }
    }

    /** The cost layers a return's movement lines created. */
    async function layersOf(orgId: string, movementLineIds: string[]) {
      if (movementLineIds.length === 0) return []
      const rows = await db
        .select({
          id: inventoryCostLayers.id,
          sourceMovementLineId: inventoryCostLayers.sourceMovementLineId,
          originCostLayerId: inventoryCostLayers.originCostLayerId,
          receivedQty: inventoryCostLayers.receivedQty,
          receivedValue: inventoryCostLayers.receivedValue,
          remainingQty: inventoryCostLayers.remainingQty,
        })
        .from(inventoryCostLayers)
        .where(eq(inventoryCostLayers.orgId, orgId))
      return rows.filter((r) => r.sourceMovementLineId && movementLineIds.includes(r.sourceMovementLineId))
    }

    /** What one outbound slice carried out of stock per unit, from the cost allocations it wrote. */
    async function sliceUnitCost(orgId: string, movementLineId: string) {
      const rows = await db
        .select({
          qty: inventoryCostAllocations.allocatedQty,
          value: inventoryCostAllocations.allocatedValue,
        })
        .from(inventoryCostAllocations)
        .where(
          and(
            eq(inventoryCostAllocations.orgId, orgId),
            eq(inventoryCostAllocations.outgoingMovementLineId, movementLineId)
          )
        )
      const qty = rows.reduce((sum, r) => sum + Number(r.qty), 0)
      const value = rows.reduce((sum, r) => sum + Number(r.value), 0)
      return qty === 0 ? null : value / qty
    }

    /** What one batch holds on hand, which is where a slice-level return has to land. */
    async function batchOnHand(tn: Tenant, batchId: string) {
      const [inv] = await db
        .select({ id: inventoryItems.id })
        .from(inventoryItems)
        .where(
          and(
            eq(inventoryItems.orgId, tn.org.id),
            eq(inventoryItems.itemId, tn.itemId),
            eq(inventoryItems.locationId, tn.locationId)
          )
        )
      if (!inv) throw new Error("the tenant has no inventory row")
      const [row] = await db
        .select({ qty: inventoryItemBatches.onHandQty })
        .from(inventoryItemBatches)
        .where(
          and(
            eq(inventoryItemBatches.orgId, tn.org.id),
            eq(inventoryItemBatches.inventoryItemId, inv.id),
            eq(inventoryItemBatches.batchId, batchId)
          )
        )
      if (!row) throw new Error("the batch has no row")
      return Number(row.qty)
    }

    it("puts the unit back on the batch the slice came from, and leaves the other batch alone", async () => {
      const tn = await arrange({ batchTracked: true })
      const view = expectOk(
        await tn.owner.api.get<ReturnableDeliveryLinesResponse>(returnableBase(tn.org.id, tn.deliveryId)),
        200
      )
      const allocations = view.lines.find((l) => l.salesDeliveryLineId === tn.deliveryLineId)!.allocations
      const slice = allocations.find((a) => a.stockMovementLineId === issuedByLine.get(tn.deliveryLineId))!
      const other = allocations.find((a) => a.batchId !== slice.batchId)!
      expect(slice.batchId).not.toBeNull()
      expect(other.batchId).not.toBeNull()

      const before = await batchOnHand(tn, slice.batchId!)
      const otherBefore = await batchOnHand(tn, other.batchId!)
      const created = expectOk(
        await tn.owner.api.post<SalesReturnDto>(base(tn.org.id), {
          json: returnBody(tn.deliveryId, [lineInput(tn.deliveryLineId, { quantity: "1" })]),
        }),
        201
      )
      expectOk(await tn.owner.api.post<SalesReturnDto>(`${base(tn.org.id)}/${created.id}/post`), 200)

      // The unit comes back to the batch the slice was issued from, not to the item in general.
      expect(await batchOnHand(tn, slice.batchId!)).toBe(before + 1)
      expect(await batchOnHand(tn, other.batchId!)).toBe(otherBefore)

      // And reversing it takes the unit back off that same batch.
      expectOk(
        await tn.owner.api.post<SalesReturnDto>(`${base(tn.org.id)}/${created.id}/reverse`, {
          json: { reason: "customer kept the goods" },
        }),
        200
      )
      expect(await batchOnHand(tn, slice.batchId!)).toBe(before)
    })

    it("posts a restock at the cost the slice left with, one layer per allocation, and names the return line", async () => {
      const tn = await arrange({ batchTracked: true })
      const created = expectOk(
        await tn.owner.api.post<SalesReturnDto>(base(tn.org.id), {
          json: returnBody(tn.deliveryId, [lineInput(tn.deliveryLineId, { quantity: "1" })]),
        }),
        201
      )
      const posted = expectOk(await tn.owner.api.post<SalesReturnDto>(`${base(tn.org.id)}/${created.id}/post`), 200)
      expect(posted.status).toBe("POSTED")
      // Opening stock is at 40.00 a unit, so one unit comes back at 4000 minor.
      expect(Number(posted.totalCost)).toBe(4000)

      const movement = await movementOf(tn.org.id, created.id)
      expect(movement).not.toBeNull()
      expect(movement!.sourceType).toBe("sales_return")
      expect(movement!.lines).toHaveLength(1)
      expect(Number(movement!.lines[0]!.quantity)).toBe(1)
      // The movement line names the return line that caused it, the way a delivery line names its own.
      expect(movement!.lines[0]!.sourceLineId).toBe(posted.lines[0]!.id)

      const layers = await layersOf(
        tn.org.id,
        movement!.lines.map((l) => l.id)
      )
      expect(layers).toHaveLength(1)
      expect(Number(layers[0]!.receivedQty)).toBe(1)
      expect(Number(layers[0]!.receivedValue)).toBe(4000)
      // The layer points back at the layer the delivery took the value from.
      expect(layers[0]!.originCostLayerId).not.toBeNull()
    })

    it("returns against the 11 slice of a 3 at 10 and 2 at 11 delivery, and leaves the 10 slice alone", async () => {
      // Khaled's own example: one delivery line issued three units from one batch at 10 and two from another
      // at 11, then a partial return against the 11 slice. The value has to come from that slice, not from
      // the item's price and not from the other batch.
      const tn = await arrange({
        batchTracked: true,
        batches: [
          { quantity: "3", cost: "10" },
          { quantity: "2", cost: "11" },
        ],
        orderQty: "5",
      })
      const view = expectOk(
        await tn.owner.api.get<ReturnableDeliveryLinesResponse>(returnableBase(tn.org.id, tn.deliveryId)),
        200
      )
      const line = view.lines.find((l) => l.salesDeliveryLineId === tn.deliveryLineId)!
      expect(line.allocations).toHaveLength(2)
      // Which layer FIFO draws from first is not part of the contract, so the slices are told apart by the cost
      // each one carried out of stock: the 11 one is what this test returns against. Two batches hold exactly
      // the five units the delivery takes, so the split cannot come out any other way.
      const slices = await Promise.all(
        line.allocations.map(async (allocation) => ({
          allocation,
          unitCost: await sliceUnitCost(tn.org.id, allocation.stockMovementLineId),
        }))
      )
      // Unit costs in minor units: 10.00 and 11.00 are 1000 and 1100 (#2094). The old [10, 11] was the
      // defect's arithmetic, not a different price.
      expect(slices.map((s) => s.unitCost ?? 0).sort((x, y) => x - y)).toEqual([1000, 1100])
      const elevenSlice = slices.find((s) => s.unitCost === 1100)!.allocation
      const tenSlice = slices.find((s) => s.unitCost === 1000)!.allocation
      // His shape: three units at 10 and two at 11 on the one delivery line.
      expect(Number(tenSlice.issuedBaseQty)).toBe(3)
      expect(Number(elevenSlice.issuedBaseQty)).toBe(2)
      expect(tenSlice.batchId).not.toBeNull()
      expect(elevenSlice.batchId).not.toBeNull()
      expect(tenSlice.batchId).not.toBe(elevenSlice.batchId)

      const tenBefore = await batchOnHand(tn, tenSlice.batchId!)
      const elevenBefore = await batchOnHand(tn, elevenSlice.batchId!)

      const created = expectOk(
        await tn.owner.api.post<SalesReturnDto>(base(tn.org.id), {
          json: returnBody(tn.deliveryId, [
            lineInput(tn.deliveryLineId, {
              quantity: "2",
              stockMovementLineId: elevenSlice.stockMovementLineId,
            }),
          ]),
        }),
        201
      )
      const posted = expectOk(await tn.owner.api.post<SalesReturnDto>(`${base(tn.org.id)}/${created.id}/post`), 200)
      // Two units at 11.00.
      expect(Number(posted.totalCost)).toBe(2200)

      const movement = await movementOf(tn.org.id, created.id)
      expect(movement!.lines).toHaveLength(1)
      expect(movement!.lines[0]!.batchId).toBe(elevenSlice.batchId)
      expect(Number(movement!.lines[0]!.quantity)).toBe(2)
      const layers = await layersOf(
        tn.org.id,
        movement!.lines.map((l) => l.id)
      )
      expect(layers).toHaveLength(1)
      expect(Number(layers[0]!.receivedQty)).toBe(2)
      expect(Number(layers[0]!.receivedValue)).toBe(2200)
      expect(layers[0]!.originCostLayerId).not.toBeNull()

      // The units land on the 11 batch; the 10 batch and its slice do not move.
      expect(await batchOnHand(tn, elevenSlice.batchId!)).toBe(elevenBefore + 2)
      expect(await batchOnHand(tn, tenSlice.batchId!)).toBe(tenBefore)
      const after = expectOk(
        await tn.owner.api.get<ReturnableDeliveryLinesResponse>(returnableBase(tn.org.id, tn.deliveryId)),
        200
      )
      const afterLine = after.lines.find((l) => l.salesDeliveryLineId === tn.deliveryLineId)!
      const returnedOn = (id: string) =>
        Number(afterLine.allocations.find((a) => a.stockMovementLineId === id)!.returnedBaseQty)
      expect(returnedOn(tenSlice.stockMovementLineId)).toBe(0)
      expect(returnedOn(elevenSlice.stockMovementLineId)).toBe(2)
    })

    it("writes a written-off line off with its own entry and moves no stock", async () => {
      const tn = await arrange()
      const created = expectOk(
        await tn.owner.api.post<SalesReturnDto>(base(tn.org.id), {
          json: returnBody(tn.deliveryId, [lineInput(tn.deliveryLineId, { quantity: "1", condition: "WRITE_OFF" })]),
        }),
        201
      )
      const posted = expectOk(await tn.owner.api.post<SalesReturnDto>(`${base(tn.org.id)}/${created.id}/post`), 200)
      expect(posted.status).toBe("POSTED")
      expect(Number(posted.totalCost)).toBe(4000)
      expect(await movementOf(tn.org.id, created.id)).toBeNull()

      const [row] = await db
        .select({
          journalEntryId: salesReturns.journalEntryId,
          writeOffJournalEntryId: salesReturns.writeOffJournalEntryId,
        })
        .from(salesReturns)
        .where(and(eq(salesReturns.orgId, tn.org.id), eq(salesReturns.id, created.id)))
      expect(row?.journalEntryId).toBeNull()
      expect(row?.writeOffJournalEntryId).not.toBeNull()
    })

    it("refuses a return past the slice, and a reversal puts the goods and the layers back", async () => {
      const tn = await arrange({ batchTracked: true })
      const first = expectOk(
        await tn.owner.api.post<SalesReturnDto>(base(tn.org.id), {
          json: returnBody(tn.deliveryId, [lineInput(tn.deliveryLineId, { quantity: "3" })]),
        }),
        201
      )
      expectOk(await tn.owner.api.post<SalesReturnDto>(`${base(tn.org.id)}/${first.id}/post`), 200)
      // The slice issued three units and three have come back: a second return cannot take it past that.
      // (The posting-time cap under the lock is unit-tested; from here the create-time rule refuses first.)
      expectFailure(
        await tn.owner.api.post(base(tn.org.id), {
          json: returnBody(tn.deliveryId, [lineInput(tn.deliveryLineId, { quantity: "3" })]),
        }),
        409,
        Code.SALES_RETURN_EXCEEDS_ALLOCATION
      )

      const reversed = expectOk(
        await tn.owner.api.post<SalesReturnDto>(`${base(tn.org.id)}/${first.id}/reverse`, {
          json: { reason: "customer kept the goods" },
        }),
        200
      )
      expect(reversed.status).toBe("REVERSED")

      const movement = await movementOf(tn.org.id, first.id)
      const layers = await layersOf(
        tn.org.id,
        movement!.lines.map((l) => l.id)
      )
      expect(layers.length).toBeGreaterThan(0)
      // Reversing takes the layers the return created back out whole, so nothing is left on them.
      for (const layer of layers) expect(Number(layer.remainingQty)).toBe(0)

      // A reversed return cannot be reversed twice, and the slice is returnable again.
      expectFailure(
        await tn.owner.api.post(`${base(tn.org.id)}/${first.id}/reverse`, { json: { reason: "again" } }),
        409,
        Code.SALES_RETURN_NOT_POSTED
      )
      const view = expectOk(
        await tn.owner.api.get<ReturnableDeliveryLinesResponse>(returnableBase(tn.org.id, tn.deliveryId)),
        200
      )
      const allocations = view.lines.find((l) => l.salesDeliveryLineId === tn.deliveryLineId)!.allocations
      expect(allocations.every((a) => Number(a.returnedBaseQty) === 0)).toBe(true)
      // And the slice can be returned again now that nothing is posted against it.
      expectOk(
        await tn.owner.api.post<SalesReturnDto>(base(tn.org.id), {
          json: returnBody(tn.deliveryId, [lineInput(tn.deliveryLineId, { quantity: "3" })]),
        }),
        201
      )
    })

    it("posts once when the same return is posted twice at the same moment", async () => {
      const tn = await arrange({ batchTracked: true })
      const created = expectOk(
        await tn.owner.api.post<SalesReturnDto>(base(tn.org.id), {
          json: returnBody(tn.deliveryId, [lineInput(tn.deliveryLineId, { quantity: "1" })]),
        }),
        201
      )
      // A double click. The header row is locked, so the second request waits there and then reads POSTED.
      // Without the lock both read DRAFT and, on a return smaller than what is left on the slice, both pass
      // the caps and post a second movement with its own layers and entry.
      const [first, second] = await Promise.all([
        tn.owner.api.post(`${base(tn.org.id)}/${created.id}/post`),
        tn.owner.api.post(`${base(tn.org.id)}/${created.id}/post`),
      ])
      expect([first.status, second.status].sort((x, y) => x - y)).toEqual([200, 409])
      const refused = first.status === 409 ? first : second
      expect((refused.body as { code?: string }).code).toBe(Code.SALES_RETURN_ALREADY_POSTED)

      // One movement, one line, one layer: the refused post changed nothing.
      const movements = await db
        .select({ id: stockMovements.id })
        .from(stockMovements)
        .where(and(eq(stockMovements.orgId, tn.org.id), eq(stockMovements.sourceId, created.id)))
      expect(movements).toHaveLength(1)
      const movement = await movementOf(tn.org.id, created.id)
      expect(movement!.lines).toHaveLength(1)
      const layers = await layersOf(
        tn.org.id,
        movement!.lines.map((l) => l.id)
      )
      expect(layers).toHaveLength(1)
      // One unit back at 40.00 is 4000 minor (#2094).
      expect(Number(layers[0]!.receivedValue)).toBe(4000)
    })

    it("lets only one of two returns through when together they would pass the slice", async () => {
      const tn = await arrange({ batchTracked: true })
      // arrange() names the three-unit slice, and the create-time cap counts posted returns only, so two
      // drafts of two units each can exist against it. Posting both at once must not get four units back.
      const first = expectOk(
        await tn.owner.api.post<SalesReturnDto>(base(tn.org.id), {
          json: returnBody(tn.deliveryId, [lineInput(tn.deliveryLineId, { quantity: "2" })]),
        }),
        201
      )
      const second = expectOk(
        await tn.owner.api.post<SalesReturnDto>(base(tn.org.id), {
          json: returnBody(tn.deliveryId, [lineInput(tn.deliveryLineId, { quantity: "2" })]),
        }),
        201
      )
      const [a, b] = await Promise.all([
        tn.owner.api.post(`${base(tn.org.id)}/${first.id}/post`),
        tn.owner.api.post(`${base(tn.org.id)}/${second.id}/post`),
      ])
      expect([a.status, b.status].sort((x, y) => x - y)).toEqual([200, 409])
      const refused = a.status === 409 ? a : b
      expect((refused.body as { code?: string }).code).toBe(Code.SALES_RETURN_EXCEEDS_ALLOCATION)

      // Two of the three units came back, never four.
      const view = expectOk(
        await tn.owner.api.get<ReturnableDeliveryLinesResponse>(returnableBase(tn.org.id, tn.deliveryId)),
        200
      )
      const slice = view.lines
        .find((l) => l.salesDeliveryLineId === tn.deliveryLineId)!
        .allocations.find((x) => x.stockMovementLineId === issuedByLine.get(tn.deliveryLineId))!
      expect(Number(slice.issuedBaseQty)).toBe(3)
      expect(Number(slice.returnedBaseQty)).toBe(2)
      expect(Number(slice.returnableBaseQty)).toBe(1)
    })

    /**
     * AC15, the zero cost line. The stock came in at an explicit zero (a zero-cost layer), so the delivery took
     * nothing out and the return gives nothing back. What matters is that the goods still move and that nothing
     * is journaled - which is also the case where a double post would have doubled silently, because there is no
     * journal entry for the unique source id to collide on.
     */
    it("posts a zero cost restock: the goods move back and no entry is written", async () => {
      const tn = await arrange({ stockCost: "0" })
      const before = await onHand(tn)
      const created = expectOk(
        await tn.owner.api.post<SalesReturnDto>(base(tn.org.id), {
          json: returnBody(tn.deliveryId, [lineInput(tn.deliveryLineId, { quantity: "1" })]),
        }),
        201
      )
      const posted = expectOk(await tn.owner.api.post<SalesReturnDto>(`${base(tn.org.id)}/${created.id}/post`), 200)
      expect(posted.status).toBe("POSTED")
      expect(Number(posted.totalCost)).toBe(0)
      // No value, so no entry of either kind (R21: the entry exists to move cost out of COGS).
      expect(posted.journalEntryId).toBeNull()
      expect(posted.writeOffJournalEntryId).toBeNull()

      const movement = await movementOf(tn.org.id, created.id)
      expect(movement).not.toBeNull()
      expect(movement!.sourceType).toBe("sales_return")
      expect(movement!.lines).toHaveLength(1)
      expect(Number(movement!.lines[0]!.quantity)).toBe(1)
      expect(movement!.lines[0]!.sourceLineId).toBe(posted.lines[0]!.id)

      // The stock is physically back even though the value is zero.
      expect(await onHand(tn)).toBe(before + 1)

      const layers = await layersOf(
        tn.org.id,
        movement!.lines.map((l) => l.id)
      )
      expect(layers).toHaveLength(1)
      expect(Number(layers[0]!.receivedQty)).toBe(1)
      expect(Number(layers[0]!.receivedValue)).toBe(0)
      expect(layers[0]!.originCostLayerId).not.toBeNull()
    })

    it("does not double a zero cost return when it is posted twice at once", async () => {
      const tn = await arrange({ stockCost: "0" })
      const created = expectOk(
        await tn.owner.api.post<SalesReturnDto>(base(tn.org.id), {
          json: returnBody(tn.deliveryId, [lineInput(tn.deliveryLineId, { quantity: "1" })]),
        }),
        201
      )
      const before = await onHand(tn)
      // The case the header lock exists for: no journal entry, so nothing downstream would have collided.
      const [first, second] = await Promise.all([
        tn.owner.api.post(`${base(tn.org.id)}/${created.id}/post`),
        tn.owner.api.post(`${base(tn.org.id)}/${created.id}/post`),
      ])
      expect([first.status, second.status].sort((x, y) => x - y)).toEqual([200, 409])
      const refused = first.status === 409 ? first : second
      expect((refused.body as { code?: string }).code).toBe(Code.SALES_RETURN_ALREADY_POSTED)

      // One unit came back, not two, and one movement was written.
      expect(await onHand(tn)).toBe(before + 1)
      const movements = await db
        .select({ id: stockMovements.id })
        .from(stockMovements)
        .where(and(eq(stockMovements.orgId, tn.org.id), eq(stockMovements.sourceId, created.id)))
      expect(movements).toHaveLength(1)
    })
  })

  /**
   * AC8: a post that fails part way leaves nothing behind, and posting twice does not post twice.
   *
   * The failure is real, not injected with a stub: the return carries a restock line and a write-off line, the
   * restock movement, its cost layer and the restock entry are written first, and the write-off entry is then
   * made to collide on the journal's unique (org, source type, source id) by posting an entry against the
   * draft's own write-off source id before the post runs. Everything the post wrote before that point has to be
   * rolled back by its transaction.
   */
  describe("fault injection and idempotency (AC8)", () => {
    /** The draft's write-off source id, which is what the write-off entry is keyed on. */
    async function writeOffSourceId(orgId: string, returnId: string) {
      const [row] = await db
        .select({ sourceId: salesReturns.writeOffSourceId, number: salesReturns.number })
        .from(salesReturns)
        .where(and(eq(salesReturns.orgId, orgId), eq(salesReturns.id, returnId)))
      if (!row?.sourceId) throw new Error("the draft has no write-off source id")
      return row
    }

    async function movementCount(orgId: string, returnId: string) {
      const rows = await db
        .select({ id: stockMovements.id })
        .from(stockMovements)
        .where(and(eq(stockMovements.orgId, orgId), eq(stockMovements.sourceId, returnId)))
      return rows.length
    }

    it("leaves nothing behind when the write-off entry fails after the movement and the restock entry", async () => {
      const tn = await arrange({ batchTracked: true })
      const before = await onHand(tn)
      const created = expectOk(
        await tn.owner.api.post<SalesReturnDto>(base(tn.org.id), {
          json: returnBody(tn.deliveryId, [
            lineInput(tn.deliveryLineId, { quantity: "1" }),
            lineInput(tn.deliveryLineId, { quantity: "1", condition: "WRITE_OFF" }),
          ]),
        }),
        201
      )
      const draft = await writeOffSourceId(tn.org.id, created.id)
      // The clash is committed before the post runs, so the post's own write-off entry cannot insert.
      const clash = await accounting.postBusinessEvent(null, tn.org.id, {
        event: "sale_return_inventory",
        costMinor: "1",
        condition: "write_off",
        sourceId: draft.sourceId,
        sourceRef: draft.number,
        date: today(),
      })
      expect(clash.success).toBe(true)

      expectFailure(
        await tn.owner.api.post(`${base(tn.org.id)}/${created.id}/post`),
        409,
        Code.SALES_RETURN_POSTING_FAILED
      )

      // The movement, its layers and the restock entry were written before the failure, and none of them stays.
      expect(await movementCount(tn.org.id, created.id)).toBe(0)
      const layers = await db
        .select({ id: inventoryCostLayers.id })
        .from(inventoryCostLayers)
        .where(eq(inventoryCostLayers.orgId, tn.org.id))
      expect(layers).toHaveLength(2) // the two opening layers, and nothing from the return
      expect(await onHand(tn)).toBe(before)

      const [row] = await db
        .select({
          status: salesReturns.status,
          journalEntryId: salesReturns.journalEntryId,
          writeOffJournalEntryId: salesReturns.writeOffJournalEntryId,
          stockMovementId: salesReturns.stockMovementId,
          totalCostAmount: salesReturns.totalCostAmount,
        })
        .from(salesReturns)
        .where(and(eq(salesReturns.orgId, tn.org.id), eq(salesReturns.id, created.id)))
      expect(row).toMatchObject({
        status: "DRAFT",
        journalEntryId: null,
        writeOffJournalEntryId: null,
        stockMovementId: null,
      })
      expect(Number(row!.totalCostAmount)).toBe(0)
    })

    it("refuses a second post and keeps the first one's movement", async () => {
      const tn = await arrange({ batchTracked: true })
      const before = await onHand(tn)
      const created = expectOk(
        await tn.owner.api.post<SalesReturnDto>(base(tn.org.id), {
          json: returnBody(tn.deliveryId, [lineInput(tn.deliveryLineId, { quantity: "1" })]),
        }),
        201
      )
      const posted = expectOk(await tn.owner.api.post<SalesReturnDto>(`${base(tn.org.id)}/${created.id}/post`), 200)
      expectFailure(
        await tn.owner.api.post(`${base(tn.org.id)}/${created.id}/post`),
        409,
        Code.SALES_RETURN_ALREADY_POSTED
      )
      // The second call changed nothing: one movement, one unit back, the same posted stamp.
      expect(await movementCount(tn.org.id, created.id)).toBe(1)
      expect(await onHand(tn)).toBe(before + 1)
      const again = expectOk(await tn.owner.api.get<SalesReturnDto>(`${base(tn.org.id)}/${created.id}`), 200)
      expect(again.status).toBe("POSTED")
      expect(again.postedAt).toBe(posted.postedAt)
      expect(Number(again.totalCost)).toBe(Number(posted.totalCost))
    })
  })

  /**
   * AC6 and AC7: what the two entries actually say, line by line.
   *
   * A restock books Dr Inventory asset / Cr Cost of goods sold; a write-off books Dr Inventory write-off /
   * Cr Cost of goods sold. Both are `sale_return_inventory` entries, so they are told apart by their source id -
   * the return itself for the restock side, and the return's own write-off source id for the write-off side,
   * because a journal source is unique per (org, source type, source id).
   */
  describe("journal line detail (AC6, AC7)", () => {
    /** The mapped account for a posting role, which is what the template's line resolves to. */
    async function mappedAccount(orgId: string, key: "INVENTORY_ASSET" | "COST_OF_GOODS_SOLD" | "INVENTORY_WRITE_OFF") {
      const [row] = await db
        .select({ accountId: accountMappings.accountId })
        .from(accountMappings)
        .where(and(eq(accountMappings.orgId, orgId), eq(accountMappings.mappingKey, key)))
      if (!row) throw new Error(`no account is mapped for ${key}`)
      return row.accountId
    }

    async function entry(orgId: string, entryId: string) {
      const [head] = await db
        .select({
          sourceType: journalEntries.sourceType,
          sourceId: journalEntries.sourceId,
          status: journalEntries.status,
          date: journalEntries.date,
        })
        .from(journalEntries)
        .where(and(eq(journalEntries.orgId, orgId), eq(journalEntries.id, entryId)))
      const lines = await db
        .select({
          lineNo: journalEntryLines.lineNo,
          accountId: journalEntryLines.accountId,
          debit: journalEntryLines.debit,
          credit: journalEntryLines.credit,
        })
        .from(journalEntryLines)
        .where(and(eq(journalEntryLines.orgId, orgId), eq(journalEntryLines.journalEntryId, entryId)))
        .orderBy(asc(journalEntryLines.lineNo))
      return { head: head!, lines }
    }

    it("books the restock to inventory and the write-off to the write-off account, both out of cost of goods sold", async () => {
      const tn = await arrange({ batchTracked: true })
      const inventory = await mappedAccount(tn.org.id, "INVENTORY_ASSET")
      const writeOff = await mappedAccount(tn.org.id, "INVENTORY_WRITE_OFF")
      const cogs = await mappedAccount(tn.org.id, "COST_OF_GOODS_SOLD")

      const created = expectOk(
        await tn.owner.api.post<SalesReturnDto>(base(tn.org.id), {
          json: returnBody(tn.deliveryId, [
            lineInput(tn.deliveryLineId, { quantity: "1" }),
            lineInput(tn.deliveryLineId, { quantity: "1", condition: "WRITE_OFF" }),
          ]),
        }),
        201
      )
      const posted = expectOk(await tn.owner.api.post<SalesReturnDto>(`${base(tn.org.id)}/${created.id}/post`), 200)
      expect(posted.journalEntryId).not.toBeNull()
      expect(posted.writeOffJournalEntryId).not.toBeNull()
      expect(posted.journalEntryId).not.toBe(posted.writeOffJournalEntryId)

      const [draft] = await db
        .select({ writeOffSourceId: salesReturns.writeOffSourceId })
        .from(salesReturns)
        .where(and(eq(salesReturns.orgId, tn.org.id), eq(salesReturns.id, created.id)))

      // The restock side: Dr Inventory asset, Cr Cost of goods sold, at the inherited value of that line.
      const restock = await entry(tn.org.id, posted.journalEntryId!)
      expect(restock.head.sourceType).toBe("sale_return_inventory")
      expect(restock.head.sourceId).toBe(created.id)
      expect(restock.head.status).toBe("POSTED")
      expect(restock.head.date).toBe(today())
      expect(restock.lines.map((l) => l.accountId)).toEqual([inventory, cogs])
      expect(Number(restock.lines[0]!.debit)).toBe(4000)
      expect(Number(restock.lines[0]!.credit)).toBe(0)
      expect(Number(restock.lines[1]!.debit)).toBe(0)
      expect(Number(restock.lines[1]!.credit)).toBe(4000)

      // The write-off side: the same shape, its own debit account, and its own source id.
      const wo = await entry(tn.org.id, posted.writeOffJournalEntryId!)
      expect(wo.head.sourceType).toBe("sale_return_inventory")
      expect(wo.head.sourceId).toBe(draft!.writeOffSourceId)
      expect(wo.head.sourceId).not.toBe(created.id)
      expect(wo.head.status).toBe("POSTED")
      expect(wo.lines.map((l) => l.accountId)).toEqual([writeOff, cogs])
      expect(Number(wo.lines[0]!.debit)).toBe(4000)
      expect(Number(wo.lines[1]!.credit)).toBe(4000)

      // Two entries of one type with different sources is the P0-03 assumption, now asserted end to end.
      const heads = await db
        .select({ id: journalEntries.id, sourceId: journalEntries.sourceId })
        .from(journalEntries)
        .where(and(eq(journalEntries.orgId, tn.org.id), eq(journalEntries.sourceType, "sale_return_inventory")))
      expect(heads).toHaveLength(2)
      expect(new Set(heads.map((h) => h.sourceId)).size).toBe(2)
    })
  })

  /**
   * AC21: the costing invariants still pass after the movements a return makes.
   *
   * The reconciliation endpoint is the module's own statement of those invariants (I1 to I7: quantity against
   * the cost records, pool arithmetic, entry consistency, every value-in line costed, the Inventory account
   * against what the engine moved, reversals netting to zero, and the account against total stock value). It is
   * run three times: after the sale, after a partial return, and after that return is reversed.
   */
  describe("costing invariants (AC21)", () => {
    interface Reconciliation {
      ok: boolean
      invariants: { id: string; status: string; offenderCount: number }[]
      ledger: { differenceMinor: string }
    }

    async function expectInvariantsPass(tn: Tenant, when: string) {
      const report = expectOk(
        await tn.owner.api.get<Reconciliation>(
          `/inventoryCosting/organizations/${tn.org.id}/inventory-costing/reconciliation`
        ),
        200
      )
      const failing = report.invariants.filter((i) => i.status !== "pass")
      expect(failing, `${when}: ${JSON.stringify(failing)}`).toEqual([])
      expect(report.ok, when).toBe(true)
      expect(Number(report.ledger.differenceMinor), when).toBe(0)
      return report
    }

    it("passes after the sale, after a partial return and after its reversal", async () => {
      const tn = await arrange({ batchTracked: true })
      const afterSale = await expectInvariantsPass(tn, "after the sale")
      expect(afterSale.invariants.map((i) => i.id)).toEqual(["I1", "I2", "I3", "I4", "I5", "I6", "I7"])

      const created = expectOk(
        await tn.owner.api.post<SalesReturnDto>(base(tn.org.id), {
          json: returnBody(tn.deliveryId, [lineInput(tn.deliveryLineId, { quantity: "1" })]),
        }),
        201
      )
      expectOk(await tn.owner.api.post<SalesReturnDto>(`${base(tn.org.id)}/${created.id}/post`), 200)
      await expectInvariantsPass(tn, "after a partial return")

      expectOk(
        await tn.owner.api.post<SalesReturnDto>(`${base(tn.org.id)}/${created.id}/reverse`, {
          json: { reason: "customer kept the goods" },
        }),
        200
      )
      await expectInvariantsPass(tn, "after the reversal")
    })
  })

})
