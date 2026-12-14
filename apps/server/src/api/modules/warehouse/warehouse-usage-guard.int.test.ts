import { beforeAll, describe, expect, it } from "vitest"
import { and, eq, isNull } from "drizzle-orm"
import {
  inventoryItems,
  organizationEntitlementOverrides,
  organizationFeatures,
  units,
  warehouseLocations,
} from "@avuny/db"
import { recomputeEntitlements } from "@avuny/entitlements"
import {
  createTestApp,
  createUserWithOrganization,
  expectFailure,
  expectOk,
  type TestApp,
} from "../../test-support/index.js"

const MULTI_WAREHOUSE_KEY = "feature.multi_warehouse"

type Owner = Awaited<ReturnType<typeof createUserWithOrganization>>["owner"]

/**
 * Warehouse usage guard, end to end against a real Postgres (issue #944).
 *
 * The guard failed open: the shared usage registry had no provider registered
 * in production, so `warehouseUsage()` answered "unused" for every warehouse
 * and deactivate/delete sailed through. The fix registers the stock-movement
 * provider (its repository reads inventory_items and stock_movement_lines)
 * and refuses the write when the usage state cannot be established — with the
 * usage-unavailable code (503), never IN_USE (409): a provider failure is an
 * ops problem, not stock (Bot-001 review, #944 follow-up). The provider is
 * registered by the API bootstrap, not by an import side effect.
 *
 * These tests run against the production wiring (the real app, the shared
 * registry), so the stocked-warehouse test fails on the unfixed code: the
 * deactivate answers 200 instead of 409.
 */
describe("warehouse usage guard (integration)", () => {
  let t: TestApp
  let db: Awaited<typeof import("../../db.js")>["db"]

  beforeAll(async () => {
    t = await createTestApp()
    db = (await import("../../db.js")).db
  })

  /** A fresh org with the multi-warehouse feature on, so a second physical warehouse can be created. */
  const newOrg = async () => {
    const { owner, org } = await createUserWithOrganization(t.app)
    await db.insert(organizationEntitlementOverrides).values({
      orgId: org.id,
      key: MULTI_WAREHOUSE_KEY,
      kind: "feature",
      value: true,
      reason: "usage guard test",
    })
    await recomputeEntitlements(db, org.id, { cause: "test" })
    await db
      .insert(organizationFeatures)
      .values({ orgId: org.id, featureKey: MULTI_WAREHOUSE_KEY, enabled: true })
    await recomputeEntitlements(db, org.id, { cause: "test" })
    return { owner, org }
  }

  const createWarehouse = async (owner: Owner, orgId: string, code: string, createDefaultLocation: boolean) =>
    expectOk(
      await owner.api.post<{ id: string }>(`/warehouse/organizations/${orgId}/warehouses`, {
        json: { code, name: code, type: "physical", createDefaultLocation },
      }),
      201
    )

  const createItem = async (owner: Owner, orgId: string) => {
    const category = expectOk(
      await owner.api.post<{ id: string }>(`/itemCategory/organizations/${orgId}/item-categories`, {
        json: { name: "Cement" },
      }),
      201
    )
    const [unit] = await db.select({ id: units.id }).from(units).where(isNull(units.orgId)).limit(1)
    return expectOk(
      await owner.api.post<{ id: string }>(`/item/organizations/${orgId}/items`, {
        json: {
          name: "Royal Cement",
          sku: "CEM-50",
          barcode: "0012345",
          categoryId: category.id,
          baseUnitId: unit!.id,
        },
      }),
      201
    )
  }

  it("refuses to deactivate a warehouse — and its location — that holds stock", async () => {
    const { owner, org } = await newOrg()
    const wh = await createWarehouse(owner, org.id, "WH-STK", true)
    const [main] = await db
      .select()
      .from(warehouseLocations)
      .where(
        and(eq(warehouseLocations.orgId, org.id), eq(warehouseLocations.warehouseId, wh.id))
      )
      .limit(1)
    expect(main).toBeDefined()
    const item = await createItem(owner, org.id)
    // Stock the MAIN bin directly: the guard reads inventory_items, so this is the
    // state it must see — how the stock got there is not under test here.
    await db.insert(inventoryItems).values({
      orgId: org.id,
      itemId: item.id,
      warehouseId: wh.id,
      locationId: main!.id,
      onHandQty: "5",
    })

    // Deactivating the warehouse must refuse: the stock-movement provider reports the stock.
    expectFailure(
      await owner.api.post(`/warehouse/organizations/${org.id}/warehouses/${wh.id}/deactivate`),
      409,
      "WAREHOUSE_NOT_EMPTY"
    )
    // Same for the location that holds the stock.
    expectFailure(
      await owner.api.post(
        `/warehouseLocation/organizations/${org.id}/locations/${main!.id}/deactivate`
      ),
      409,
      "WAREHOUSE_LOCATION_NOT_EMPTY"
    )
  })

  it("lets an unused warehouse be deactivated and a never-used one be deleted", async () => {
    const { owner, org } = await newOrg()
    const empty = await createWarehouse(owner, org.id, "WH-EMP", true)
    const deactivated = expectOk(
      await owner.api.post<{ id: string; isActive: boolean }>(
        `/warehouse/organizations/${org.id}/warehouses/${empty.id}/deactivate`
      ),
      200
    )
    expect(deactivated.isActive).toBe(false)

    const fresh = await createWarehouse(owner, org.id, "WH-NEW", false)
    const deleted = expectOk(
      await owner.api.delete<{ id: string }>(`/warehouse/organizations/${org.id}/warehouses/${fresh.id}`),
      200
    )
    expect(deleted.id).toBe(fresh.id)
  })
})
