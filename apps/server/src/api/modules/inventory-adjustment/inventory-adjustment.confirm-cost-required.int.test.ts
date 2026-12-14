import { beforeAll, describe, expect, it } from "vitest"
import { and, eq, isNull } from "drizzle-orm"
import {
  inventoryAdjustmentReasons,
  items,
  units,
  warehouseLocations,
} from "@avuny/db"
import {
  createTestApp,
  createUserWithOrganization,
  expectFailure,
  expectOk,
  type TestApp,
} from "../../test-support/index.js"

/**
 * #1473: confirming a gain adjustment whose line has no unit cost returned a generic 500
 * ("An error occurred") even though the service returns the precise domain code
 * INVENTORY_ADJUSTMENT_COST_REQUIRED and the module error table maps it to 422 with a named
 * message. The confirm route's local error map omitted that code (and
 * INVENTORY_ADJUSTMENT_JOURNAL_FAILED), and its completeness cast hid the omission. This
 * drives the exact request through the HTTP route and expects the 422 the table declares.
 */
describe("inventory adjustment confirm without unit cost (integration, #1473)", { timeout: 120_000 }, () => {
  let t: TestApp
  let db: typeof import("../../db.js").db
  let adjustments: typeof import("./index.js").inventoryAdjustmentService
  let seedDefaults: typeof import("../warehouse/warehouse.defaults.js").seedInventoryDefaults

  beforeAll(async () => {
    t = await createTestApp()
    db = (await import("../../db.js")).db
    adjustments = (await import("./index.js")).inventoryAdjustmentService
    seedDefaults = (await import("../warehouse/warehouse.defaults.js")).seedInventoryDefaults
  })

  it("answers 422 INVENTORY_ADJUSTMENT_COST_REQUIRED, not a generic 500", async () => {
    const { owner, org } = await createUserWithOrganization(t.app)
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
    const [surplus] = await db
      .select({ id: inventoryAdjustmentReasons.id })
      .from(inventoryAdjustmentReasons)
      .where(eq(inventoryAdjustmentReasons.code, "COUNT_SURPLUS"))
      .limit(1)
    const category = expectOk(
      await owner.api.post<{ id: string }>(`/itemCategory/organizations/${org.id}/item-categories`, {
        json: { name: "Cement" },
      }),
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
    await db.update(items).set({ isBatchTracked: false }).where(eq(items.id, item.id))

    // A gain: counted 5 against a system quantity of 0, with no unit cost on the line.
    const created = await adjustments.create(owner.id, org.id, {
      date: "2026-11-20",
      warehouseId: bin!.warehouseId,
      reasonId: surplus!.id,
      lines: [{ itemId: item.id, locationId: bin!.id, unitId: unit!.id, countedQuantity: "5" }],
    })
    if (!created.success) throw new Error(`create failed: ${created.error}`)

    const res = await owner.api.post(
      `/inventoryAdjustment/organizations/${org.id}/inventory-adjustments/${created.data.id}/confirm`
    )
    expectFailure(res, 422, "INVENTORY_ADJUSTMENT_COST_REQUIRED")
    expect((res.body as { message?: string } | undefined)?.message).not.toBe(
      "An error occurred"
    )
  })
})
