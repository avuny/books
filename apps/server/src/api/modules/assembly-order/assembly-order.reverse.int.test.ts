import { beforeAll, describe, expect, it } from "vitest"
import { and, eq, isNull, sql } from "drizzle-orm"
import { inventoryItems, journalEntries, journalEntryLines, organizationEntitlements, units, warehouseLocations } from "@avuny/db"
import { getEntitlementSnapshot } from "@avuny/entitlements"
import { AssemblyOrderErrorCode as Code } from "@avuny/contracts/assembly-order"
import {
  createTestApp,
  createUserWithOrganization,
  expectFailure,
  expectOk,
  type TestApp,
} from "../../test-support/index.js"
import { assertAssemblyReconciled } from "./assembly-order.reconciliation.check.js"

/**
 * Assembly order reversal on a real database (SPEC 9.4, AC11-AC12): a full reverse restores the
 * component stock and the FIFO layers, takes the produced output back out, reverses the
 * absorbed-cost journal by swapping its lines, and refuses the reverse as soon as any of the
 * produced stock was used.
 */
describe("assembly-order reverse (integration)", { timeout: 120_000 }, () => {
  let t: TestApp
  let db: typeof import("../../db.js").db
  let accounting: ReturnType<typeof import("../accounting/index.js").getAccountingService>
  let seedDefaults: typeof import("../warehouse/warehouse.defaults.js").seedInventoryDefaults

  beforeAll(async () => {
    t = await createTestApp()
    db = (await import("../../db.js")).db
    accounting = (await import("../accounting/index.js")).getAccountingService()
    seedDefaults = (await import("../warehouse/warehouse.defaults.js")).seedInventoryDefaults
  })

  async function arrange() {
    const { owner, org } = await createUserWithOrganization(t.app)
    await getEntitlementSnapshot(db, org.id)
    await db
      .update(organizationEntitlements)
      .set({
        resolved: sql`jsonb_set(resolved, '{limits}', coalesce(resolved->'limits', '{}'::jsonb) || ${sql.raw(`'{"limit.assembly_orders_per_month": 1000}'::jsonb`)})`,
      })
      .where(eq(organizationEntitlements.orgId, org.id))
    await db.transaction((tx) => seedDefaults(tx, org.id))
    await db.transaction(async (tx) => {
      const chart = await accounting.initializeChartOfAccounts(org.id, tx)
      if (!chart.success) throw new Error(`chart failed: ${chart.error}`)
    })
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
    const [unit] = await db.select({ id: units.id }).from(units).where(isNull(units.orgId)).limit(1)
    const category = expectOk(
      await owner.api.post<{ id: string }>(`/itemCategory/organizations/${org.id}/item-categories`, {
        json: { name: "Assembly" },
      }),
      201
    )
    const makeItem = async (name: string, extra: Record<string, unknown> = {}) =>
      expectOk(
        await owner.api.post<{ id: string }>(`/item/organizations/${org.id}/items`, {
          json: {
            name,
            categoryId: category.id,
            baseUnitId: unit!.id,
            canAssembled: false,
            isReturnable: false,
            isInventoryTracked: true,
            isExpiryTracked: false,
            inventoryValuationMethod: "fifo",
            allowNegativeStock: false,
            ...extra,
          },
        }),
        201
      )
    const part = await makeItem("Part", {
      openingStock: { lines: [{ locationId: bin!.id, quantity: "50", cost: "110" }] },
    })
    const kit = await makeItem("Kit", { canAssembled: true })
    const kit2 = await makeItem("Kit 2", { canAssembled: true })
    const labor = expectOk(
      await owner.api.get<{ items: { id: string; isActive: boolean }[] }>(
        `/assemblyCostType/organizations/${org.id}/assembly-cost-types`
      ),
      200
    ).items.filter((c) => c.isActive)[0]!
    const base = `/assemblyOrder/organizations/${org.id}/assembly-orders`
    const today = new Date().toISOString().slice(0, 10)
    const orderBody = (extra: Record<string, unknown> = {}) => ({
      warehouseId: bin!.warehouseId,
      assemblyDate: today,
      output: { itemId: kit.id, toLocationId: bin!.id, unitId: unit!.id, quantity: "10" },
      components: [{ itemId: part.id, fromLocationId: bin!.id, unitId: unit!.id, quantity: "20" }],
      ...extra,
    })
    const onHand = async (itemId: string) => {
      const [r] = await db
        .select({ qty: inventoryItems.onHandQty })
        .from(inventoryItems)
        .where(and(eq(inventoryItems.orgId, org.id), eq(inventoryItems.itemId, itemId)))
      return Number(r?.qty ?? 0)
    }
    const journalFor = async (orderId: string) => {
      const entries = await db
        .select()
        .from(journalEntries)
        .where(and(eq(journalEntries.orgId, org.id), eq(journalEntries.sourceType, "assembly_cost"), eq(journalEntries.sourceId, orderId)))
      return entries
    }
    const postOrder = async (extra: Record<string, unknown> = {}) => {
      const created = expectOk(await owner.api.post<any>(base, { json: orderBody(extra) }), 201)
      const posted = expectOk(await owner.api.post<any>(`${base}/${created.id}/post`, { json: {} }), 200)
      return { id: created.id as string, posted }
    }
    return { owner, org, bin: bin!, unit: unit!, part, kit, kit2, labor, base, orderBody, onHand, journalFor, postOrder }
  }

  it("reverses a posted order: stock, layers and journal all roll back (AC11)", async () => {
    const a = await arrange()
    const { id, posted } = await a.postOrder({ costLines: [{ costTypeId: a.labor.id, amountMinor: "500" }] })
    expect(await a.onHand(a.part.id)).toBe(30)
    expect(await a.onHand(a.kit.id)).toBe(10)

    const reversed = expectOk(await a.owner.api.post<any>(`${a.base}/${id}/reverse`, { json: { reason: "Wrong kit" } }), 200)
    expect(reversed.status).toBe("REVERSED")

    // The component stock is back and the produced stock is gone.
    expect(await a.onHand(a.part.id)).toBe(50)
    expect(await a.onHand(a.kit.id)).toBe(0)

    // The original journal is REVERSED and a swapped reversal entry stands against it.
    const journals = await a.journalFor(id)
    const original = journals.find((j) => j.id === posted.journalEntryId)!
    expect(original.status).toBe("REVERSED")
    const reversal = journals.find((j) => j.reversalOfId === original.id)!
    expect(reversal.status).toBe("POSTED")
    const lines = await db.select().from(journalEntryLines).where(eq(journalEntryLines.journalEntryId, reversal.id))
    const originalLines = await db.select().from(journalEntryLines).where(eq(journalEntryLines.journalEntryId, original.id))
    for (const l of originalLines) {
      const swapped = lines.find((s) => String(s.accountId) === String(l.accountId))!
      expect(Number(swapped.debit)).toBe(Number(l.credit))
      expect(Number(swapped.credit)).toBe(Number(l.debit))
    }

    // The restored layer is consumable again at its original cost.
    const second = await a.postOrder()
    expect(second.posted.materialCostMinor).toBe("220000") // 20 x 110.00 in minor units (#2094)

    // AC15: the invariants hold after the reverse.
    await assertAssemblyReconciled(a.org.id)
  })

  it("reverses an order without additional cost: no journal to undo (AC10 + AC11)", async () => {
    const a = await arrange()
    const { id, posted } = await a.postOrder()
    expect(posted.journalEntryId).toBeNull()

    const reversed = expectOk(await a.owner.api.post<any>(`${a.base}/${id}/reverse`, { json: { reason: "Wrong kit" } }), 200)
    expect(reversed.status).toBe("REVERSED")
    expect(await a.onHand(a.part.id)).toBe(50)
    expect(await a.onHand(a.kit.id)).toBe(0)
    expect(await a.journalFor(id)).toHaveLength(0)

    // AC15: the invariants hold after a reverse with no journal.
    await assertAssemblyReconciled(a.org.id)
  })

  it("refuses the reverse once any of the produced stock was used (AC12)", async () => {
    const a = await arrange()
    const first = await a.postOrder()
    // A second order consumes 4 of the 10 produced kits.
    const second = await a.postOrder({
      output: { itemId: a.kit2.id, toLocationId: a.bin.id, unitId: a.unit.id, quantity: "1" },
      components: [{ itemId: a.kit.id, fromLocationId: a.bin.id, unitId: a.unit.id, quantity: "4" }],
    })
    expect(second.posted.status).toBe("POSTED")

    expectFailure(
      await a.owner.api.post(`${a.base}/${first.id}/reverse`, { json: { reason: "Undo" } }),
      409,
      Code.ASSEMBLY_OUTPUT_ALREADY_USED
    )
    const fetched = expectOk(await a.owner.api.get<any>(`${a.base}/${first.id}`), 200)
    expect(fetched.status).toBe("POSTED")
    // The partial consumption still reverses cleanly on its own.
    const reversed = expectOk(await a.owner.api.post<any>(`${a.base}/${second.id}/reverse`, { json: { reason: "Undo" } }), 200)
    expect(reversed.status).toBe("REVERSED")
  })

  it("refuses a second reverse (R27)", async () => {
    const a = await arrange()
    const { id } = await a.postOrder()
    expectOk(await a.owner.api.post<any>(`${a.base}/${id}/reverse`, { json: { reason: "Wrong kit" } }), 200)
    expectFailure(
      await a.owner.api.post(`${a.base}/${id}/reverse`, { json: { reason: "Again" } }),
      409,
      Code.ASSEMBLY_ORDER_ALREADY_REVERSED
    )
  })

  it("refuses to reverse a draft (R27)", async () => {
    const a = await arrange()
    const created = expectOk(await a.owner.api.post<any>(a.base, { json: a.orderBody() }), 201)
    expectFailure(
      await a.owner.api.post(`${a.base}/${created.id}/reverse`, { json: { reason: "Draft" } }),
      409,
      Code.ASSEMBLY_ORDER_NOT_POSTED
    )
  })

  it("rejects an unauthenticated reverse", async () => {
    const a = await arrange()
    const { id } = await a.postOrder()
    expectFailure(await t.anonymous.post(`${a.base}/${id}/reverse`, { json: { reason: "x" } }), 401)
  })
})
