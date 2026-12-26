import { beforeAll, describe, expect, it } from "vitest"
import { and, eq, isNull, sql } from "drizzle-orm"
import { accountMappings, assemblyOrders, journalEntries, journalEntryLines, organizationEntitlements, stockMovements, units, warehouseLocations } from "@avuny/db"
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
 * Assembly order posting on a real database (SPEC 9.2, AC3-AC10): the consume is costed by the
 * engine and lands in the consumptions, the output inherits material + additional cost, the
 * absorbed-cost journal is written only when additional cost is above zero, and the stock,
 * mapping and draft gates refuse the post without side effects.
 */
describe("assembly-order post (integration)", { timeout: 120_000 }, () => {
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

  async function arrange(grantQuota = true) {
    const { owner, org } = await createUserWithOrganization(t.app)
    // The starter matrix gives the free plan 10 assembly orders per month; the tests set the
    // limit explicitly: 1000 for the happy paths, 0 for the quota-refusal case.
    await getEntitlementSnapshot(db, org.id)
    await db
      .update(organizationEntitlements)
      .set({
        resolved: sql`jsonb_set(resolved, '{limits}', coalesce(resolved->'limits', '{}'::jsonb) || ${sql.raw(`'{"limit.assembly_orders_per_month": ${grantQuota ? 1000 : 0}}'::jsonb`)})`,
      })
      .where(eq(organizationEntitlements.orgId, org.id))
    await db.transaction((tx) => seedDefaults(tx, org.id))
    // A new organization has no chart of accounts in tests (the seed runs once before them).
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
    // 50 base units in stock at 110.00 per unit; an order consumes 20 of them (220000 minor, #2094).
    const part = await makeItem("Part", {
      openingStock: { lines: [{ locationId: bin!.id, quantity: "50", cost: "110" }] },
    })
    const kit = await makeItem("Kit", { canAssembled: true })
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
    const movementCount = () =>
      db.select({ id: stockMovements.id }).from(stockMovements).where(eq(stockMovements.orgId, org.id))
    const journalFor = async (orderId: string) => {
      const [entry] = await db
        .select()
        .from(journalEntries)
        .where(
          and(
            eq(journalEntries.orgId, org.id),
            eq(journalEntries.sourceType, "assembly_cost"),
            eq(journalEntries.sourceId, orderId)
          )
        )
        .limit(1)
      if (!entry) return null
      const lines = await db
        .select()
        .from(journalEntryLines)
        .where(eq(journalEntryLines.journalEntryId, entry.id))
      return { entry, lines }
    }
    const mappedAccount = async (key: "ASSEMBLY_COST_ABSORBED" | "INVENTORY_ASSET") => {
      const [row] = await db
        .select({ accountId: accountMappings.accountId })
        .from(accountMappings)
        .where(and(eq(accountMappings.orgId, org.id), eq(accountMappings.mappingKey, key)))
        .limit(1)
      return row?.accountId ?? null
    }
    return { owner, org, bin: bin!, unit: unit!, part, kit, labor, base, orderBody, movementCount, journalFor, mappedAccount }
  }

  it("posts an order with additional cost: engine cost in the consumptions, output inherits it, journal balances (AC3-AC5)", async () => {
    const a = await arrange()
    const created = expectOk(
      await a.owner.api.post<any>(a.base, {
        json: a.orderBody({ costLines: [{ costTypeId: a.labor.id, amountMinor: "500" }] }),
      }),
      201
    )

    const posted = expectOk(await a.owner.api.post<any>(`${a.base}/${created.id}/post`, { json: {} }), 200)
    expect(posted.status).toBe("POSTED")
    expect(posted.materialCostMinor).toBe("220000") // 20 x 110.00 in minor units
    expect(posted.additionalCostMinor).toBe("500")
    expect(posted.totalCostMinor).toBe("220500") // 220000 material + 500 additional cost
    expect(posted.currency).toBeTruthy()
    expect(posted.consumeMovementId).toBeTruthy()
    expect(posted.produceMovementId).toBeTruthy()
    expect(posted.journalEntryId).toBeTruthy()
    expect(posted.outputs[0].resultValueMinor).toBe("220500")

    const trace = expectOk(await a.owner.api.get<any>(`${a.base}/${created.id}/trace`), 200)
    expect(trace.status).toBe("POSTED")
    expect(trace.components).toHaveLength(1)
    expect(trace.components[0].valueMinor).toBe("220000")
    expect(trace.output.valueMinor).toBe("220500")

    const journal = await a.journalFor(created.id)
    expect(journal).not.toBeNull()
    expect(journal!.entry.id).toBe(posted.journalEntryId)
    expect(journal!.entry.status).toBe("POSTED")
    const inventoryAccount = await a.mappedAccount("INVENTORY_ASSET")
    const absorbedAccount = await a.mappedAccount("ASSEMBLY_COST_ABSORBED")
    expect(absorbedAccount).toBeTruthy()
    const debit = journal!.lines.find((l) => String(l.accountId) === String(inventoryAccount))
    const credit = journal!.lines.find((l) => String(l.accountId) === String(absorbedAccount))
    expect(Number(debit?.debit)).toBe(500)
    expect(Number(credit?.credit)).toBe(500)

    // AC15: the invariants hold after the post.
    await assertAssemblyReconciled(a.org.id)
  })

  it("posts an order without cost lines: no journal, the output inherits the material cost only (AC10)", async () => {
    const a = await arrange()
    const created = expectOk(await a.owner.api.post<any>(a.base, { json: a.orderBody() }), 201)

    const posted = expectOk(await a.owner.api.post<any>(`${a.base}/${created.id}/post`, { json: {} }), 200)
    expect(posted.status).toBe("POSTED")
    expect(posted.materialCostMinor).toBe("220000")
    expect(posted.additionalCostMinor).toBe("0")
    expect(posted.totalCostMinor).toBe("220000")
    expect(posted.journalEntryId).toBeNull()
    expect(posted.outputs[0].resultValueMinor).toBe("220000")
    expect(await a.journalFor(created.id)).toBeNull()

    // AC15: the invariants hold without a journal too.
    await assertAssemblyReconciled(a.org.id)
  })

  it("refuses a second post (AC6)", async () => {
    const a = await arrange()
    const created = expectOk(await a.owner.api.post<any>(a.base, { json: a.orderBody() }), 201)
    expectOk(await a.owner.api.post<any>(`${a.base}/${created.id}/post`, { json: {} }), 200)

    const before = (await a.movementCount()).length
    expectFailure(
      await a.owner.api.post(`${a.base}/${created.id}/post`, { json: {} }),
      409,
      Code.ASSEMBLY_ORDER_NOT_DRAFT
    )
    expect((await a.movementCount()).length).toBe(before)
  })

  it("blocks the post when the stock is short and writes nothing (AC7)", async () => {
    const a = await arrange()
    const created = expectOk(
      await a.owner.api.post<any>(a.base, {
        json: a.orderBody({
          components: [{ itemId: a.part.id, fromLocationId: a.bin.id, unitId: a.unit.id, quantity: "60" }],
        }),
      }),
      201
    )

    const before = (await a.movementCount()).length
    expectFailure(
      await a.owner.api.post(`${a.base}/${created.id}/post`, { json: {} }),
      409,
      Code.ASSEMBLY_INSUFFICIENT_STOCK
    )
    expect((await a.movementCount()).length).toBe(before)
    const fetched = expectOk(await a.owner.api.get<any>(`${a.base}/${created.id}`), 200)
    expect(fetched.status).toBe("DRAFT")
  })

  it("fails the post without side effects when the absorbed-cost mapping is missing (AC9)", async () => {
    const a = await arrange()
    const created = expectOk(
      await a.owner.api.post<any>(a.base, {
        json: a.orderBody({ costLines: [{ costTypeId: a.labor.id, amountMinor: "500" }] }),
      }),
      201
    )
    await db
      .delete(accountMappings)
      .where(and(eq(accountMappings.orgId, a.org.id), eq(accountMappings.mappingKey, "ASSEMBLY_COST_ABSORBED")))

    const before = (await a.movementCount()).length
    expectFailure(
      await a.owner.api.post(`${a.base}/${created.id}/post`, { json: {} }),
      422,
      Code.ASSEMBLY_MAPPING_MISSING
    )
    expect((await a.movementCount()).length).toBe(before)
    const fetched = expectOk(await a.owner.api.get<any>(`${a.base}/${created.id}`), 200)
    expect(fetched.status).toBe("DRAFT")
  })

  it("refuses the create when the plan has no assembly quota left and writes nothing (403)", async () => {
    const a = await arrange(false)
    const orderCount = () =>
      db
        .select({ id: assemblyOrders.id })
        .from(assemblyOrders)
        .where(eq(assemblyOrders.orgId, a.org.id))
    const before = (await orderCount()).length
    expectFailure(
      await a.owner.api.post(a.base, { json: a.orderBody() }),
      403,
      Code.ASSEMBLY_ORDER_LIMIT_REACHED
    )
    // The refused create must roll back: no order row or lines may commit.
    expect((await orderCount()).length).toBe(before)
    const listed = expectOk(await a.owner.api.get<any>(a.base), 200)
    expect(listed.items).toHaveLength(before)
  })

  it("rejects an unauthenticated post", async () => {
    const a = await arrange()
    const created = expectOk(await a.owner.api.post<any>(a.base, { json: a.orderBody() }), 201)
    expectFailure(await t.anonymous.post(`${a.base}/${created.id}/post`, { json: {} }), 401)
  })
})
