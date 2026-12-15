import { beforeAll, describe, expect, it } from "vitest"
import { and, eq, isNull } from "drizzle-orm"
import {
  salesOrderLines,
  salesOrders,
  units,
  warehouseLocations,
  warehouses,
} from "@avuny/db"
import { db } from "../../db.js"
import {
  createSalesOrderRepository,
  salesOrderDetailHeaderSelect,
  salesOrderDetailLineSelect,
} from "./sales-order.repository.js"
import {
  createOrganization,
  createTestApp,
  createUser,
  expectOk,
  type TestApp,
} from "../../test-support/index.js"
import { seedInventoryDefaults } from "../warehouse/warehouse.defaults.js"

/**
 * #1325 (batch of #1060): the findDetail selects read `name` from two joined tables in
 * the head (warehouse, creator) and four in the lines (item, warehouse, location, unit).
 * Every joined column now carries an explicit output name, as a defensive convention:
 * the generated SQL has one unambiguous label per column, so no consumer that reads rows
 * by label can mix one table's value up with another's.
 *
 * Read the value assertions below with their limit, per the review on PR #1079: the
 * mapped Drizzle/Neon path maps rows by selected-field position, so duplicate labels do
 * not collapse there and these assertions would pass on the old select too. They are
 * value-shape coverage, not proof of an old failure. The regression test is the
 * generated-SQL assertion at the bottom of this file: it fails if any required alias is
 * removed. A unit test with a fake repository cannot see any of this: the fake returns
 * whatever shape the test hands it. This one reads through the real join, with every
 * joined name deliberately different from the others.
 */
describe("sales order repository against the database", () => {
  let t: TestApp

  beforeAll(async () => {
    t = await createTestApp()
  })

  it("findDetail gives every joined name its own table's value", async () => {
    const creator = await createUser(t.app, { name: "Creator Carol" })
    const org = await createOrganization(creator)
    await db.transaction((tx) => seedInventoryDefaults(tx, org.id))

    const [bin] = await db
      .select()
      .from(warehouseLocations)
      .where(
        and(
          eq(warehouseLocations.orgId, org.id),
          eq(warehouseLocations.isStockable, true),
          isNull(warehouseLocations.systemRole)
        )
      )
      .limit(1)
    expect(bin).toBeDefined()

    // Every joined name in this org is a value no other joined row shares, so a
    // collapsed column cannot hide behind an equal value.
    await db
      .update(warehouses)
      .set({ name: "Warehouse Alpha" })
      .where(eq(warehouses.id, bin!.warehouseId))
    await db
      .update(warehouseLocations)
      .set({ name: "Location Bravo" })
      .where(eq(warehouseLocations.id, bin!.id))

    const [unit] = await db
      .select()
      .from(units)
      .where(isNull(units.orgId))
      .limit(1)
    expect(unit).toBeDefined()

    const customer = expectOk(
      await creator.api.post<{ id: string }>(
        `/party/organizations/${org.id}/parties`,
        {
          json: {
            partyType: "ORGANIZATION",
            displayName: "Customer Delta",
            legalName: "Customer Delta Ltd",
            roles: ["CUSTOMER"],
          },
        }
      ),
      201
    )

    const category = expectOk(
      await creator.api.post<{ id: string }>(
        `/itemCategory/organizations/${org.id}/item-categories`,
        { json: { name: "Cement" } }
      ),
      201
    )
    const item = expectOk(
      await creator.api.post<{ id: string }>(
        `/item/organizations/${org.id}/items`,
        {
          json: {
            name: "Item Echo",
            categoryId: category.id,
            baseUnitId: unit!.id,
            canAssembled: false,
            isReturnable: true,
            isInventoryTracked: true,
            isExpiryTracked: false,
            inventoryValuationMethod: "fifo",
            allowNegativeStock: false,
          },
        }
      ),
      201
    )

    // Header and line inserted directly: the join under test is the read, and the
    // create journey needs module/entitlement arrangement this test does not exercise.
    const [order] = await db
      .insert(salesOrders)
      .values({
        orgId: org.id,
        number: "SO-000001",
        partyId: customer.id,
        orderDate: "2026-12-01",
        currency: org.defaultCurrency,
        warehouseId: bin!.warehouseId,
        createdBy: creator.id,
      })
      .returning()
    expect(order).toBeDefined()

    await db.insert(salesOrderLines).values({
      orgId: org.id,
      salesOrderId: order!.id,
      lineNo: 1,
      itemId: item.id,
      warehouseId: bin!.warehouseId,
      locationId: bin!.id,
      unitId: unit!.id,
      orderedQty: "2",
      orderedBaseQty: "2",
      baseUnitFactorSnapshot: "1",
      unitPrice: 1000,
      lineNetAmount: 2000,
      // The column is NOT NULL with no default: a row written outside the service must still say what its
      // document recorded, and history that proves nothing is TAX_UNKNOWN (#1390).
      documentTaxStatus: "TAX_UNKNOWN",
    })

    const detail = await createSalesOrderRepository({ db }).findDetail(
      org.id,
      order!.id
    )
    expect(detail).not.toBeNull()

    const headerNames = [detail!.row.warehouseName, detail!.row.createdByName]
    expect(new Set(headerNames).size).toBe(2)
    expect(detail!.row).toMatchObject({
      partyName: "Customer Delta",
      warehouseName: "Warehouse Alpha",
      createdByName: "Creator Carol",
    })

    expect(detail!.lines).toHaveLength(1)
    const [line] = detail!.lines
    const lineNames = [
      line!.itemName,
      line!.warehouseName,
      line!.locationName,
      line!.unitName,
    ]
    expect(new Set(lineNames).size).toBe(4)
    expect(line).toMatchObject({
      itemName: "Item Echo",
      warehouseName: "Warehouse Alpha",
      locationName: "Location Bravo",
      locationCode: bin!.code,
      unitName: unit!.name,
      unitSymbol: unit!.symbol,
    })
  })

  it("the generated SQL carries an explicit alias for every joined column", () => {
    // The regression test for the #1060 convention: built from the repository's own
    // select objects (not a copy), so removing an alias from the repository fails this.
    // toSQL() renders the query without executing it, so no database is needed here.
    const headerSql = db
      .select(salesOrderDetailHeaderSelect)
      .from(salesOrders)
      .toSQL().sql
    for (const alias of ["party_name", "warehouse_name", "created_by_name"]) {
      expect(headerSql).toContain(`as "${alias}"`)
    }

    const lineSql = db
      .select(salesOrderDetailLineSelect)
      .from(salesOrderLines)
      .toSQL().sql
    for (const alias of [
      "item_name",
      "warehouse_name",
      "location_name",
      "location_code",
      "unit_name",
      "unit_symbol",
    ]) {
      expect(lineSql).toContain(`as "${alias}"`)
    }
  })
})
