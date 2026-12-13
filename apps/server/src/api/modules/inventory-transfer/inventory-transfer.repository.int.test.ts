import { beforeAll, describe, expect, it } from "vitest"
import { randomUUID } from "node:crypto"
import { and, eq, isNull } from "drizzle-orm"
import {
  inventoryTransferLines,
  inventoryTransfers,
  units,
  warehouseLocations,
  warehouses,
} from "@avuny/db"
import { db } from "../../db.js"
import {
  createInventoryTransferRepository,
  inventoryTransferDetailHeaderSelect,
  inventoryTransferDetailLineSelect,
  inventoryTransferListJoinedSelect,
} from "./inventory-transfer.repository.js"
import {
  createOrganization,
  createTestApp,
  createUser,
  expectOk,
  type TestApp,
} from "../../test-support/index.js"
import { seedInventoryDefaults } from "../warehouse/warehouse.defaults.js"

/**
 * #1339 (part of #1060): the findDetail and list selects read `name` from both the
 * source and destination warehouse, `code` from both locations and `symbol` from both
 * units. Every joined column now carries an explicit output name, as a defensive
 * convention: the generated SQL has one unambiguous label per column, so no consumer
 * that reads rows by label can mix one side's value up with the other's.
 *
 * Read the value assertions below with their limit, per the review on PR #1079: the
 * mapped Drizzle/Neon path maps rows by selected-field position, so duplicate labels
 * do not collapse there and these assertions would pass on the old select too. They are
 * value-shape coverage, not proof of an old failure. The regression test is the
 * generated-SQL assertion at the bottom of this file: it fails if any required alias is
 * removed. A unit test with a fake repository cannot see any of this: the fake returns
 * whatever shape the test hands it. This one reads through the real join, with the
 * source and destination names, codes and symbols deliberately different.
 */
describe("inventory transfer repository against the database", () => {
  let t: TestApp

  beforeAll(async () => {
    t = await createTestApp()
  })

  async function arrange() {
    const owner = await createUser(t.app, { name: "Transfer Owner" })
    const org = await createOrganization(owner)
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

    const [seededWarehouse] = await db
      .select()
      .from(warehouses)
      .where(eq(warehouses.id, bin!.warehouseId))
      .limit(1)
    expect(seededWarehouse).toBeDefined()

    // The seeded warehouse and bin become the source side, renamed so no other joined
    // row shares their values.
    await db
      .update(warehouses)
      .set({ name: "Source Warehouse Alpha", code: "WH-SRC" })
      .where(eq(warehouses.id, seededWarehouse!.id))
    await db
      .update(warehouseLocations)
      .set({ name: "Source Location", code: "LOC-SRC", fullCode: "WH-SRC/LOC-SRC" })
      .where(eq(warehouseLocations.id, bin!.id))

    // The destination side is a clone of the seeded rows with its own name and codes,
    // so every required column, enum and path field is exactly what the seed produces.
    const { id: _whId, createdAt: _whCreated, updatedAt: _whUpdated, ...warehouseRest } = seededWarehouse!
    const [destinationWarehouse] = await db
      .insert(warehouses)
      .values({ ...warehouseRest, name: "Destination Warehouse Beta", code: "WH-DST", isDefault: false })
      .returning()
    expect(destinationWarehouse).toBeDefined()

    const { id: _locId, createdAt: _locCreated, updatedAt: _locUpdated, ...locationRest } = bin!
    // ck_warehouse_location_path requires the last path element to be the row's own id,
    // so the clone carries a fresh id and a path that ends with it.
    const destinationLocationId = randomUUID()
    const [destinationLocation] = await db
      .insert(warehouseLocations)
      .values({
        ...locationRest,
        id: destinationLocationId,
        warehouseId: destinationWarehouse!.id,
        name: "Destination Location",
        code: "LOC-DST",
        fullCode: "WH-DST/LOC-DST",
        // Barcode is unique per organization; the clone does not carry the source bin's.
        barcode: null,
        pathIds: [...bin!.pathIds.slice(0, -1), destinationLocationId],
      })
      .returning()
    expect(destinationLocation).toBeDefined()

    // Two system units: their names and symbols are distinct by unique constraint.
    const [unitA, unitB] = await db
      .select()
      .from(units)
      .where(isNull(units.orgId))
      .limit(2)
    expect(unitA).toBeDefined()
    expect(unitB).toBeDefined()

    const category = expectOk(
      await owner.api.post<{ id: string }>(`/itemCategory/organizations/${org.id}/item-categories`, {
        json: { name: "Cement" },
      }),
      201
    )
    const item = expectOk(
      await owner.api.post<{ id: string }>(`/item/organizations/${org.id}/items`, {
        json: {
          name: "Item One",
          categoryId: category.id,
          baseUnitId: unitA!.id,
          canAssembled: false,
          isReturnable: true,
          isInventoryTracked: true,
          // Batch tracking always follows inventory tracking for stocked items.
          isBatchTracked: true,
          isExpiryTracked: false,
          inventoryValuationMethod: "fifo",
          allowNegativeStock: false,
        },
      }),
      201
    )

    // A DRAFT transfer with its line, inserted directly: the public API would also
    // validate stock and locations against the service rules, which is not what this
    // test is about.
    const [transfer] = await db
      .insert(inventoryTransfers)
      .values({
        orgId: org.id,
        number: "TRF-000001",
        date: "2026-12-01",
        sourceWarehouseId: seededWarehouse!.id,
        destinationWarehouseId: destinationWarehouse!.id,
        status: "DRAFT",
        createdBy: owner.id,
      })
      .returning()
    expect(transfer).toBeDefined()

    await db.insert(inventoryTransferLines).values({
      orgId: org.id,
      transferId: transfer!.id,
      lineNo: 1,
      itemId: item.id,
      sourceLocationId: bin!.id,
      destinationLocationId: destinationLocation!.id,
      unitId: unitA!.id,
      baseUnitId: unitB!.id,
      requestedQty: "1",
      requestedBaseQty: "1",
    })

    return { org, transferId: transfer!.id, unitA: unitA!, unitB: unitB! }
  }

  it("findDetail gives both warehouse names, both location codes and both symbols their own values", async () => {
    const a = await arrange()
    const repo = createInventoryTransferRepository({ db })

    const detail = await repo.findDetail(a.org.id, a.transferId)
    expect(detail).not.toBeNull()
    expect(detail!.row.sourceWarehouseName).toBe("Source Warehouse Alpha")
    expect(detail!.row.destinationWarehouseName).toBe("Destination Warehouse Beta")
    expect(detail!.row.sourceWarehouseName).not.toBe(detail!.row.destinationWarehouseName)

    expect(detail!.lines).toHaveLength(1)
    const [line] = detail!.lines
    expect(line).toMatchObject({
      itemName: "Item One",
      sourceLocationCode: "LOC-SRC",
      destinationLocationCode: "LOC-DST",
      unitSymbol: a.unitA.symbol,
      baseUnitSymbol: a.unitB.symbol,
    })
    expect(line!.sourceLocationCode).not.toBe(line!.destinationLocationCode)
    expect(line!.unitSymbol).not.toBe(line!.baseUnitSymbol)
  })

  it("list gives the source and destination warehouses their own names", async () => {
    const a = await arrange()
    const repo = createInventoryTransferRepository({ db })

    const { rows, total } = await repo.list(a.org.id, { page: 1, pageSize: 20 })
    expect(total).toBe(1)
    expect(rows).toHaveLength(1)
    expect(rows[0]).toMatchObject({
      lineCount: 1,
      sourceWarehouseName: "Source Warehouse Alpha",
      destinationWarehouseName: "Destination Warehouse Beta",
    })
    expect(rows[0]!.sourceWarehouseName).not.toBe(rows[0]!.destinationWarehouseName)
  })

  it("the generated SQL carries an explicit alias for every joined column", () => {
    // The regression test for the #1339 convention: built from the repository's own
    // select objects (not a copy), so removing an alias from the repository fails this.
    // toSQL() renders the query without executing it, so no database is needed here.
    const headerSql = db.select(inventoryTransferDetailHeaderSelect).from(inventoryTransfers).toSQL().sql
    for (const alias of ["source_warehouse_name", "destination_warehouse_name"]) {
      expect(headerSql).toContain(`as "${alias}"`)
    }

    const lineSql = db.select(inventoryTransferDetailLineSelect).from(inventoryTransferLines).toSQL().sql
    for (const alias of ["item_name", "source_location_code", "destination_location_code", "unit_symbol", "base_unit_symbol"]) {
      expect(lineSql).toContain(`as "${alias}"`)
    }

    const listSql = db.select(inventoryTransferListJoinedSelect).from(inventoryTransfers).toSQL().sql
    for (const alias of ["source_warehouse_name", "destination_warehouse_name"]) {
      expect(listSql).toContain(`as "${alias}"`)
    }
  })
})
