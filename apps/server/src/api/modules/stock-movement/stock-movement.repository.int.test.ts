import { describe, expect, it } from "vitest"
import { and, eq } from "drizzle-orm"
import {
  inventoryItemBatches,
  inventoryItems,
  warehouseLocations,
  warehouses,
} from "@avuny/db"
import { db } from "../../db.js"
import { stockMovementBatchBalanceSelect } from "./stock-movement.repository.js"

/**
 * #1063: the balance select reads from `inventory_item_batches` joined to `inventory_items`,
 * `warehouses` and `warehouse_locations`. `warehouses` and `warehouse_locations` both have a
 * `name` and a `type` column, so without an explicit output name the generated SQL carries
 * `"name"` twice and `"type"` twice, and anything reading the result set by label keeps the
 * last one: the row reports the location's name and type in its warehouse fields.
 *
 * The regression test is the generated-SQL assertion below, which needs no database because
 * `toSQL()` renders the statement without executing it. A value assertion through the real
 * join would not catch this: the mapped Drizzle path reads rows by selected-field position, so
 * the duplicate labels never collapse there (the note recorded on #1065 and PR #1079). A unit
 * test with a fake repository cannot see it either, since the fake returns whatever shape the
 * test hands it.
 */
describe("stock movement balance select", () => {
  const renderedSql = () =>
    db
      .select(stockMovementBatchBalanceSelect)
      .from(inventoryItemBatches)
      .innerJoin(
        inventoryItems,
        and(
          eq(inventoryItems.orgId, inventoryItemBatches.orgId),
          eq(inventoryItems.id, inventoryItemBatches.inventoryItemId)
        )
      )
      .innerJoin(
        warehouses,
        and(
          eq(warehouses.orgId, inventoryItems.orgId),
          eq(warehouses.id, inventoryItems.warehouseId)
        )
      )
      .innerJoin(
        warehouseLocations,
        and(
          eq(warehouseLocations.orgId, inventoryItems.orgId),
          eq(warehouseLocations.id, inventoryItems.locationId)
        )
      )
      .toSQL().sql

  it("gives every column taken from a joined table its own output name", () => {
    const rendered = renderedSql()

    for (const alias of [
      "warehouseName",
      "warehouseType",
      "locationName",
      "locationType",
    ]) {
      expect(rendered).toContain(`as "${alias}"`)
    }
  })

  it("leaves no bare name or type column that could stand for either table", () => {
    const rendered = renderedSql()

    // An unaliased column renders as the quoted column with no `as` between it and the comma
    // that ends the select entry.
    for (const bare of [
      '"warehouses"."name",',
      '"warehouses"."type",',
      '"warehouseLocations"."name",',
      '"warehouseLocations"."type",',
    ]) {
      expect(rendered).not.toContain(bare)
    }
  })
})
