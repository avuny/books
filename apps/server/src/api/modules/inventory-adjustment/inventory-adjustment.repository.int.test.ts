import { beforeAll, describe, expect, it } from "vitest"
import { and, eq, isNull } from "drizzle-orm"
import {
  batches,
  inventoryAdjustmentLines,
  inventoryAdjustmentReasons,
  inventoryAdjustments,
  journalEntries,
  stockMovements,
  units,
  warehouseLocations,
  warehouses,
} from "@avuny/db"
import { db } from "../../db.js"
import { createInventoryAdjustmentRepository, inventoryAdjustmentDetailHeaderSelect, inventoryAdjustmentDetailLineSelect, inventoryAdjustmentListJoinedSelect } from "./inventory-adjustment.repository.js"
import {
  createOrganization,
  createTestApp,
  createUser,
  expectOk,
  type TestApp,
} from "../../test-support/index.js"
import { seedInventoryDefaults } from "../warehouse/warehouse.defaults.js"

/**
 * #1065: the findDetail and list selects read `name` from up to four joined tables (`code`
 * twice, `symbol` twice). Every joined column now carries an explicit output name, as a
 * defensive convention: the generated SQL has one unambiguous label per column, so no
 * consumer that reads rows by label can mix one table's value up with another's.
 *
 * Read the value assertions below with their limit, per the review on PR #1079: the mapped
 * Drizzle/Neon path maps rows by selected-field position, so duplicate labels do not
 * collapse there and these assertions would pass on the old select too. They are
 * value-shape coverage, not proof of an old failure. The regression test is the
 * generated-SQL assertion at the bottom of this file: it fails if any required alias is
 * removed. A unit test with a fake repository cannot see any of this: the fake returns
 * whatever shape the test hands it. This one reads through the real join, with every
 * joined name, code and symbol deliberately different from the others.
 */
describe("inventory adjustment repository against the database", () => {
  let t: TestApp

  beforeAll(async () => {
    t = await createTestApp()
  })

  async function arrange() {
    const creator = await createUser(t.app, { name: "Creator Carol" })
    const org = await createOrganization(creator)
    const confirmer = await createUser(t.app, { name: "Confirmer Dan" })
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

    // Every joined name and code in this org is a value no other joined row shares, so a
    // collapsed column cannot hide behind an equal value.
    await db
      .update(warehouses)
      .set({ name: "Warehouse Alpha", code: "WH-ALPHA" })
      .where(eq(warehouses.id, bin!.warehouseId))
    await db
      .update(warehouseLocations)
      .set({ name: "Location Bravo" })
      .where(eq(warehouseLocations.id, bin!.id))

    const [shortage] = await db
      .select()
      .from(inventoryAdjustmentReasons)
      .where(eq(inventoryAdjustmentReasons.code, "COUNT_SHORTAGE"))
      .limit(1)
    expect(shortage).toBeDefined()
    // A system reason is shared with every other test, so this org gets its own reason
    // instead of renaming the seeded one. The direction is copied from the seeded row.
    const [reason] = await db
      .insert(inventoryAdjustmentReasons)
      .values({
        orgId: org.id,
        code: "RSN-BETA",
        name: "Reason Beta",
        direction: shortage!.direction,
        isSystem: false,
        isActive: true,
        sortOrder: 1,
      })
      .returning()
    expect(reason).toBeDefined()

    // Two system units: their names and symbols are distinct by unique constraint.
    const [unitA, unitB] = await db
      .select()
      .from(units)
      .where(isNull(units.orgId))
      .limit(2)
    expect(unitA).toBeDefined()
    expect(unitB).toBeDefined()

    const category = expectOk(
      await creator.api.post<{ id: string }>(`/itemCategory/organizations/${org.id}/item-categories`, {
        json: { name: "Cement" },
      }),
      201
    )
    const item = expectOk(
      await creator.api.post<{ id: string }>(`/item/organizations/${org.id}/items`, {
        json: {
          name: "Item One",
          categoryId: category.id,
          baseUnitId: unitA!.id,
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

    const [journalEntry] = await db
      .insert(journalEntries)
      .values({
        orgId: org.id,
        entrySeq: 1,
        entryNumber: "JE-000001",
        date: "2026-11-20",
        currency: "USD",
        status: "DRAFT",
      })
      .returning()
    expect(journalEntry).toBeDefined()

    // #1198: the posting carries the three facts the detail names it by. The type is a value no
    // other column in the row holds, so a collapsed join cannot pass for it.
    const [movement] = await db
      .insert(stockMovements)
      .values({
        orgId: org.id,
        type: "purchase",
        postedAt: new Date("2026-11-21T09:30:00.000Z"),
        sourceRef: "GRN-000042",
      })
      .returning()
    expect(movement).toBeDefined()

    // A DRAFT adjustment with a confirmer and a journal entry is not a state the public
    // API can produce in one step (confirm sets both through the posting flow), so the
    // header and its line are inserted directly.
    const [adjustment] = await db
      .insert(inventoryAdjustments)
      .values({
        orgId: org.id,
        number: "ADJ-000001",
        date: "2026-11-20",
        warehouseId: bin!.warehouseId,
        reasonId: reason!.id,
        status: "DRAFT",
        createdBy: creator.id,
        confirmedBy: confirmer.id,
        journalEntryId: journalEntry!.id,
        stockMovementId: movement!.id,
      })
      .returning()
    expect(adjustment).toBeDefined()

    const [batch] = await db
      .insert(batches)
      .values({ orgId: org.id, itemId: item.id, batchNumber: "BATCH-001" })
      .returning()
    expect(batch).toBeDefined()

    await db.insert(inventoryAdjustmentLines).values({
      orgId: org.id,
      adjustmentId: adjustment!.id,
      lineNo: 1,
      itemId: item.id,
      locationId: bin!.id,
      unitId: unitA!.id,
      baseUnitId: unitB!.id,
      batchId: batch!.id,
      countedQuantity: "1",
      systemQuantityBase: "1",
      countedQuantityBase: "1",
      quantityDeltaBase: "0",
    })

    return {
      org,
      adjustmentId: adjustment!.id,
      movementId: movement!.id,
      bin: bin!,
      unitA: unitA!,
      unitB: unitB!,
    }
  }

  it("findDetail gives every joined name, code and symbol its own table's value", async () => {
    const a = await arrange()
    const repo = createInventoryAdjustmentRepository({ db })

    const detail = await repo.findDetail(a.org.id, a.adjustmentId)
    expect(detail).not.toBeNull()

    // The four header names must all differ — a collapsed or mixed-up column would show
    // here as two fields holding the same table's value.
    const headerNames = [
      detail!.row.warehouseName,
      detail!.row.reasonName,
      detail!.row.createdByName,
      detail!.row.confirmedByName,
    ]
    expect(new Set(headerNames).size).toBe(4)
    expect(detail!.row).toMatchObject({
      warehouseName: "Warehouse Alpha",
      warehouseCode: "WH-ALPHA",
      reasonName: "Reason Beta",
      reasonCode: "RSN-BETA",
      journalEntryNumber: "JE-000001",
      createdByName: "Creator Carol",
      confirmedByName: "Confirmer Dan",
      stockMovementType: "purchase",
      stockMovementSourceRef: "GRN-000042",
    })
    // The posted date comes from the movement's own row, not the adjustment's or the journal's.
    expect(detail!.row.stockMovementPostedAt).toBeInstanceOf(Date)
    expect((detail!.row.stockMovementPostedAt as Date).toISOString()).toBe(
      "2026-11-21T09:30:00.000Z"
    )

    expect(detail!.lines).toHaveLength(1)
    const [line] = detail!.lines
    const lineNames = [line!.itemName, line!.locationName, line!.unitName, line!.baseUnitName]
    expect(new Set(lineNames).size).toBe(4)
    expect(line).toMatchObject({
      itemName: "Item One",
      locationName: "Location Bravo",
      locationCode: a.bin.code,
      unitName: a.unitA.name,
      unitSymbol: a.unitA.symbol,
      baseUnitName: a.unitB.name,
      baseUnitSymbol: a.unitB.symbol,
      batchNumber: "BATCH-001",
    })
    expect(line!.unitSymbol).not.toBe(line!.baseUnitSymbol)
  })

  it("a movement with no source document still reports its type and posted date", async () => {
    // The fallback the decision asks for: an adjustment posts a movement with no source document,
    // and the detail still names it by type and date rather than printing nothing.
    const a = await arrange()
    const repo = createInventoryAdjustmentRepository({ db })
    await db
      .update(stockMovements)
      .set({ sourceRef: null })
      .where(eq(stockMovements.id, a.movementId))

    const detail = await repo.findDetail(a.org.id, a.adjustmentId)
    expect(detail!.row.stockMovementSourceRef).toBeNull()
    expect(detail!.row.stockMovementType).toBe("purchase")
    expect(detail!.row.stockMovementPostedAt).toBeInstanceOf(Date)
  })

  it("list gives the warehouse and reason their own names and codes", async () => {
    const a = await arrange()
    const repo = createInventoryAdjustmentRepository({ db })

    const { rows, total } = await repo.list(a.org.id, { page: 1, pageSize: 20 })
    expect(total).toBe(1)
    expect(rows).toHaveLength(1)
    expect(rows[0]).toMatchObject({
      lineCount: 1,
      warehouseName: "Warehouse Alpha",
      warehouseCode: "WH-ALPHA",
      reasonName: "Reason Beta",
      reasonCode: "RSN-BETA",
    })
    expect(rows[0]!.warehouseName).not.toBe(rows[0]!.reasonName)
    expect(rows[0]!.warehouseCode).not.toBe(rows[0]!.reasonCode)
  })

  it("the generated SQL carries an explicit alias for every joined column", () => {
    // The regression test for the #1065 convention: built from the repository's own
    // select objects (not a copy), so removing an alias from the repository fails this.
    // toSQL() renders the query without executing it, so no database is needed here.
    const headerSql = db.select(inventoryAdjustmentDetailHeaderSelect).from(inventoryAdjustments).toSQL().sql
    for (const alias of ["warehouse_name", "warehouse_code", "reason_name", "reason_code", "journal_entry_number", "stock_movement_type", "stock_movement_posted_at", "stock_movement_source_ref", "created_by_name", "confirmed_by_name"]) {
      expect(headerSql).toContain(`as "${alias}"`)
    }

    const lineSql = db.select(inventoryAdjustmentDetailLineSelect).from(inventoryAdjustmentLines).toSQL().sql
    for (const alias of ["item_name", "location_name", "location_code", "unit_name", "unit_symbol", "base_unit_name", "base_unit_symbol", "batch_number"]) {
      expect(lineSql).toContain(`as "${alias}"`)
    }

    const listSql = db.select(inventoryAdjustmentListJoinedSelect).from(inventoryAdjustments).toSQL().sql
    for (const alias of ["warehouse_name", "warehouse_code", "reason_name", "reason_code"]) {
      expect(listSql).toContain(`as "${alias}"`)
    }
  })
})
