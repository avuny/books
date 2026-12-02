import { beforeAll, describe, expect, it } from "vitest"
import { and, eq, isNull, sql } from "drizzle-orm"
import { organizationEntitlements, units, warehouseLocations } from "@avuny/db"
import { getEntitlementSnapshot } from "@avuny/entitlements"
import { AssemblyOrderErrorCode as Code } from "@avuny/contracts/assembly-order"
import {
  createTestApp,
  createUserWithOrganization,
  expectFailure,
  expectOk,
  type TestApp,
} from "../../test-support/index.js"

/**
 * Assembly order routes on a real database: auth, body validation, the draft lifecycle,
 * BOM scaling, the preview and tenant isolation. Posting is phase 5 and not covered here.
 */
describe("assembly-order routes (integration)", { timeout: 120_000 }, () => {
  let t: TestApp
  let db: typeof import("../../db.js").db
  let seedDefaults: typeof import("../warehouse/warehouse.defaults.js").seedInventoryDefaults

  beforeAll(async () => {
    t = await createTestApp()
    db = (await import("../../db.js")).db
    seedDefaults = (await import("../warehouse/warehouse.defaults.js")).seedInventoryDefaults
  })

  it("rejects unauthenticated requests", async () => {
    const base = "/assemblyOrder/organizations/00000000-0000-0000-0000-000000000000/assembly-orders"
    expectFailure(await t.anonymous.get(base), 401)
    expectFailure(await t.anonymous.post(base, { json: {} }), 401)
  })

  async function arrange() {
    const { owner, org } = await createUserWithOrganization(t.app)
    // The free plan starts with 0 assembly orders per month (starter data); the tests grant 1000.
    await getEntitlementSnapshot(db, org.id)
    await db
      .update(organizationEntitlements)
      .set({
        resolved: sql`jsonb_set(resolved, '{limits}', coalesce(resolved->'limits', '{}'::jsonb) || '{"limit.assembly_orders_per_month": 1000}'::jsonb)`,
      })
      .where(eq(organizationEntitlements.orgId, org.id))
    await db.transaction((tx) => seedDefaults(tx, org.id))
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
            isBatchTracked: false,
            isExpiryTracked: false,
            inventoryValuationMethod: "fifo",
            allowNegativeStock: false,
            ...extra,
          },
        }),
        201
      )
    // 10 base units in stock at 110 minor per unit, so the preview can price it and see availability.
    const part = await makeItem("Part", {
      openingStock: { lines: [{ locationId: bin!.id, quantity: "10", cost: "110" }] },
    })
    const kit = await makeItem("Kit", { canAssembled: true })
    const other = await makeItem("Other", { canAssembled: true })
    // Cost types seed lazily on first read.
    const labor = expectOk(
      await owner.api.get<{ items: { id: string; isActive: boolean }[] }>(
        `/assemblyCostType/organizations/${org.id}/assembly-cost-types`
      ),
      200
    ).items.filter((c) => c.isActive)[0]!
    const base = `/assemblyOrder/organizations/${org.id}/assembly-orders`
    const bomBase = `/billOfMaterials/organizations/${org.id}/boms`
    const bom = expectOk(
      await owner.api.post<any>(bomBase, {
        json: {
          code: "BOM-KIT",
          name: "Kit recipe",
          outputItemId: kit.id,
          outputUnitId: unit!.id,
          outputQty: "1",
          lines: [{ itemId: part.id, unitId: unit!.id, quantity: "2", scrapPercent: "0" }],
          costLines: [{ costTypeId: labor.id, amountMinor: "1000", scalesWithQty: true }],
        },
      }),
      201
    )
    const today = new Date().toISOString().slice(0, 10)
    const orderBody = {
      warehouseId: bin!.warehouseId,
      assemblyDate: today,
      output: { itemId: kit.id, toLocationId: bin!.id, unitId: unit!.id, quantity: "10" },
      components: [{ itemId: part.id, fromLocationId: bin!.id, unitId: unit!.id, quantity: "20" }],
    }
    return { owner, org, bin: bin!, unit: unit!, part, kit, other, labor, base, bom, orderBody, today }
  }

  it("validates the body with 422", async () => {
    const { owner, base } = await arrange()
    expectFailure(await owner.api.post(base, { json: {} }), 422)
    expectFailure(await owner.api.post(`${base}/preview`, { json: { warehouseId: "nope" } }), 422)
  })

  it("creates, reads, lists, updates, cancels and deletes a draft", async () => {
    const { owner, base, orderBody, part, bin, unit } = await arrange()

    const created = expectOk(await owner.api.post<any>(base, { json: orderBody }), 201)
    expect(created.number).toMatch(/^ASM-\d{6,}$/)
    expect(created.status).toBe("DRAFT")
    expect(created.mode).toBe("SINGLE_STEP")
    expect(created.components).toHaveLength(1)
    expect(created.components[0].baseQty).toBe("20.000000")
    expect(created.components[0].plannedBaseQty).toBeNull()
    expect(created.outputs).toHaveLength(1)
    expect(created.outputs[0].baseQty).toBe("10.000000")
    expect(created.totalCostMinor).toBeNull()

    const fetched = expectOk(await owner.api.get<any>(`${base}/${created.id}`), 200)
    expect(fetched.id).toBe(created.id)

    const list = expectOk(await owner.api.get<any>(base), 200)
    expect(list.items.map((i: any) => i.id)).toContain(created.id)
    expect(list.total).toBeGreaterThanOrEqual(1)

    const updated = expectOk(
      await owner.api.patch<any>(`${base}/${created.id}`, {
        json: {
          notes: "edited",
          components: [{ itemId: part.id, fromLocationId: bin.id, unitId: unit.id, quantity: "5" }],
        },
      }),
      200
    )
    expect(updated.notes).toBe("edited")
    expect(updated.components[0].baseQty).toBe("5.000000")

    const cancelled = expectOk(await owner.api.post<any>(`${base}/${created.id}/cancel`, { json: {} }), 200)
    expect(cancelled.status).toBe("CANCELLED")
    // Cancelled is not draft: edits and a second cancel are refused.
    expectFailure(await owner.api.patch(`${base}/${created.id}`, { json: { notes: "again" } }), 409, Code.ASSEMBLY_ORDER_NOT_DRAFT)

    const second = expectOk(await owner.api.post<any>(base, { json: orderBody }), 201)
    expect(second.number).not.toBe(created.number)
    expectOk(await owner.api.delete(`${base}/${second.id}`), 200)
    expectFailure(await owner.api.get(`${base}/${second.id}`), 404, Code.ASSEMBLY_ORDER_NOT_FOUND)
  })

  it("scales a bill of materials to the order and copies its cost lines", async () => {
    const { owner, base, orderBody, bom } = await arrange()
    const created = expectOk(
      await owner.api.post<any>(base, {
        json: {
          ...orderBody,
          bomId: bom.id,
          components: [{ itemId: orderBody.components[0]!.itemId, fromLocationId: orderBody.components[0]!.fromLocationId, unitId: orderBody.components[0]!.unitId }],
          costLines: undefined,
        },
      }),
      201
    )
    expect(created.bomId).toBe(bom.id)
    expect(created.components[0].plannedBaseQty).toBe("20.000000") // 2 per output x 10 outputs
    expect(created.components[0].baseQty).toBe("20.000000")
    expect(created.components[0].quantity).toBe("20.000000")
    expect(created.components[0].bomLineId).toBeTruthy()
    expect(created.costLines).toHaveLength(1)
    expect(created.costLines[0].amountMinor).toBe("10000") // 1000 x 10
  })

  it("rejects a BOM that produces another item", async () => {
    const { owner, base, orderBody, bom, other, bin, unit } = await arrange()
    expectFailure(
      await owner.api.post(base, {
        json: {
          ...orderBody,
          bomId: bom.id,
          output: { itemId: other.id, toLocationId: bin.id, unitId: unit.id, quantity: "1" },
          components: [],
        },
      }),
      422,
      Code.ASSEMBLY_BOM_OUTPUT_MISMATCH
    )
  })

  it("previews the estimate without saving anything", async () => {
    const { owner, base, orderBody } = await arrange()
    const before = expectOk(await owner.api.get<any>(base), 200).total
    const preview = expectOk(await owner.api.post<any>(`${base}/preview`, { json: orderBody }), 200)
    expect(preview.isEstimate).toBe(true)
    expect(preview.components).toHaveLength(1)
    expect(preview.components[0].availableBaseQty).toBe("10.000000")
    expect(preview.components[0].isAvailable).toBe(false) // 20 needed, 10 available
    expect(preview.components[0].estimatedValueMinor).toBe("2200") // 20 x 110 minor
    expect(preview.estimatedMaterialCostMinor).toBe("2200")
    expect(preview.warnings.length).toBeGreaterThan(0)
    const after = expectOk(await owner.api.get<any>(base), 200).total
    expect(after).toBe(before)
  })

  it("traces a draft: the output is known, nothing is consumed yet", async () => {
    const { owner, base, orderBody } = await arrange()
    const created = expectOk(await owner.api.post<any>(base, { json: orderBody }), 201)
    const trace = expectOk(await owner.api.get<any>(`${base}/${created.id}/trace`), 200)
    expect(trace.orderId).toBe(created.id)
    expect(trace.status).toBe("DRAFT")
    expect(trace.output.itemId).toBe(orderBody.output.itemId)
    expect(trace.output.valueMinor).toBeNull()
    expect(trace.components).toEqual([])
    expectFailure(await t.anonymous.get(`${base}/${created.id}/trace`), 401)
  })

  it("keeps organizations apart", async () => {
    const first = await arrange()
    const created = expectOk(await first.owner.api.post<any>(first.base, { json: first.orderBody }), 201)
    const second = await arrange()
    expectFailure(
      await second.owner.api.get(`${second.base}/${created.id}`),
      404,
      Code.ASSEMBLY_ORDER_NOT_FOUND
    )
  })
})
