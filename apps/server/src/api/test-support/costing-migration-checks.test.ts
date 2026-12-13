/**
 * The P1-04 rehearsal's parsing half (#1406), tested without a database.
 *
 * The queries themselves need a real Postgres and are exercised by the rehearsal job. What can be
 * pinned here is the reading of the migration's own SQL: if the migration changes shape, this fails
 * rather than the rehearsal quietly asserting less.
 */
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import { MIGRATIONS_DIR } from "./env.js"
import { orphanQuery, parseAddedNotNullColumns } from "./costing-migration-checks.js"

const TAG = "0037_inventory_costing_foundation"
const sql = readFileSync(join(MIGRATIONS_DIR, `${TAG}.sql`), "utf8")

describe("parseAddedNotNullColumns", () => {
  it("finds a column added as NOT NULL with a default", () => {
    const parsed = parseAddedNotNullColumns(
      'ALTER TABLE "inventory_cost_layers" ADD COLUMN "is_zero_cost" boolean DEFAULT false NOT NULL;'
    )
    expect(parsed).toEqual([{ table: "inventory_cost_layers", column: "is_zero_cost" }])
  })

  it("ignores a column added as nullable", () => {
    const parsed = parseAddedNotNullColumns(
      'ALTER TABLE "inventory_cost_layers" ADD COLUMN "cost_source" "inventory_cost_source";'
    )
    expect(parsed).toEqual([])
  })

  it("finds every NOT NULL column the costing migration adds", () => {
    // Pinned on purpose: a new NOT NULL column in this migration changes what the rehearsal has to
    // assert, so it should break this test rather than slip through. Update the list deliberately.
    expect(parseAddedNotNullColumns(sql)).toEqual([
      { table: "inventory_cost_allocations", column: "kind" },
      { table: "inventory_cost_layers", column: "is_zero_cost" },
      { table: "inventory_cost_layers", column: "needs_review" },
      { table: "inventory_adjustment_lines", column: "is_zero_cost" },
    ])
  })

  it("reads the migration the rehearsal names", () => {
    // A renamed or renumbered migration must not turn the rehearsal into a no-op that passes.
    assert.ok(sql.includes("CREATE TABLE"), "the migration file should still create tables")
  })
})

describe("orphanQuery", () => {
  it("tests a composite key as one tuple, not one column at a time", () => {
    const query = orphanQuery({
      name: "fk_inventory_cost_layer_inventory_item",
      table: "inventory_cost_layers",
      columns: ["org_id", "inventory_item_id", "item_id"],
      refTable: "inventory_items",
      refColumns: ["org_id", "id", "item_id"],
    })
    // One EXISTS over the tuple. A per-column version of this check reported 810 phantom orphans on
    // the rehearsal's own fixtures, because `org_id -> inventory_items.org_id` matches nothing alone.
    expect(query).toContain(
      "where (c.\"org_id\", c.\"inventory_item_id\", c.\"item_id\") is not null"
    )
    expect(query).toContain(
      'where (p."org_id", p."id", p."item_id") = (c."org_id", c."inventory_item_id", c."item_id")'
    )
    // MATCH SIMPLE: a row with any NULL in the key satisfies the constraint without a parent.
    expect(query).toContain("is not null")
  })

  it("handles a single-column key", () => {
    const query = orphanQuery({
      name: "inventory_adjustments_reason_id_inventory_adjustment_reasons_id",
      table: "inventory_adjustments",
      columns: ["reason_id"],
      refTable: "inventory_adjustment_reasons",
      refColumns: ["id"],
    })
    expect(query).toContain('where (c."reason_id") is not null')
    expect(query).toContain('where (p."id") = (c."reason_id")')
  })
})
