import { readFileSync } from "node:fs"
import { resolve } from "node:path"
import { describe, expect, it } from "vitest"

import {
  GRANDFATHERED,
  columnsCreatedHere,
  compatMarker,
  incompatibleStatements,
} from "./migration-compat.js"

/**
 * The migration-compatibility rule (#1762), exercised per shape and then against the real migrations.
 *
 * The rule exists because `deploy.yml` migrates before it deploys: a failed deploy leaves production
 * on the previous release's code against the new schema, and the only thing that makes that harmless
 * is a migration the previous release can still write through.
 */

const DRIZZLE_DIR = resolve(__dirname, "../../db/drizzle")

const kinds = (sql: string) => incompatibleStatements(sql).map((f) => f.kind)

describe("each incompatible shape is caught", () => {
  it("SET NOT NULL without a default", () => {
    // The shape 0121 shipped: nullable, backfill, then NOT NULL. Safe for the rows, unsafe for the
    // deploy, because the previous release's insert never names the column.
    const sql = [
      'ALTER TABLE "sales_order_lines" ADD COLUMN "document_tax_status" text;',
      '--> statement-breakpoint',
      `UPDATE "sales_order_lines" SET "document_tax_status" = 'TAX_UNKNOWN' WHERE "document_tax_status" IS NULL;`,
      '--> statement-breakpoint',
      'ALTER TABLE "sales_order_lines" ALTER COLUMN "document_tax_status" SET NOT NULL;',
    ].join("\n")
    expect(kinds(sql)).toEqual(["set_not_null_without_default"])
    expect(incompatibleStatements(sql)[0]!.why).toMatch(/previous release's insert into sales_order_lines is rejected/)
  })

  it("ADD COLUMN ... NOT NULL without a default", () => {
    const sql = 'ALTER TABLE "items" ADD COLUMN "sku" text NOT NULL;'
    expect(kinds(sql)).toEqual(["add_not_null_column_without_default"])
  })

  it("DROP COLUMN", () => {
    const sql = 'ALTER TABLE "items" DROP COLUMN "legacy_code";'
    expect(kinds(sql)).toEqual(["drop_column"])
  })

  it("RENAME COLUMN and RENAME TO", () => {
    expect(kinds('ALTER TABLE "items" RENAME COLUMN "code" TO "sku";')).toEqual(["rename"])
    expect(kinds('ALTER TABLE "items" RENAME TO "catalog_items";')).toEqual(["rename"])
  })

  it("CHECK on a column an earlier release already writes (#1909)", () => {
    // The shape #1909 adds: the constraint is new, the column is not, and the previous release
    // writes it, so a value that release inserts can be rejected by the new constraint.
    const sql =
      'ALTER TABLE "items" ADD CONSTRAINT "ck_item_sku_len" CHECK ("items"."sku" is null or char_length("items"."sku") <= 100);'
    const found = incompatibleStatements(sql, { earlierColumns: new Set(["items.sku"]) })
    expect(found.map((f) => f.kind)).toEqual(["check_on_existing_column"])
    expect(found[0]!.why).toMatch(/items\.sku/)
  })

  it("UNIQUE on a column an earlier release already writes (#1909)", () => {
    const sql = 'ALTER TABLE "vendor_bill_lines" ADD CONSTRAINT "ux_vendor_bill_line_org_id" UNIQUE("org_id","id");'
    const found = incompatibleStatements(sql, {
      earlierColumns: new Set(["vendor_bill_lines.org_id"]),
    })
    expect(found.map((f) => f.kind)).toEqual(["unique_on_existing_column"])
    expect(found[0]!.why).toMatch(/vendor_bill_lines\.org_id/)
  })

  it("neither fires on a column this migration creates (#1909 criterion 2)", () => {
    const sql = [
      'CREATE TABLE "widgets" (',
      '  "id" uuid PRIMARY KEY,',
      '  "kind" text NOT NULL',
      ');',
      '--> statement-breakpoint',
      `ALTER TABLE "widgets" ADD CONSTRAINT "ck_widget_kind" CHECK ("widgets"."kind" in ('a', 'b'));`,
      '--> statement-breakpoint',
      `ALTER TABLE "items" ADD COLUMN "grade" text;`,
      '--> statement-breakpoint',
      `ALTER TABLE "items" ADD CONSTRAINT "ck_item_grade" CHECK ("items"."grade" in ('A', 'B'));`,
    ].join("\n")
    expect(incompatibleStatements(sql, { earlierColumns: new Set(["items.grade"]) })).toEqual([])
  })

  it("neither fires on a pre-existing column no earlier entry creates (#1909 criterion 2)", () => {
    const sql =
      'ALTER TABLE "items" ADD CONSTRAINT "ck_item_sku_len" CHECK ("items"."sku" is null or char_length("items"."sku") <= 100);'
    expect(incompatibleStatements(sql, { earlierColumns: new Set(["items.other_column"]) })).toEqual([])
  })

  it("reports every statement, not only the first", () => {
    const sql = [
      'ALTER TABLE "a" DROP COLUMN "x";',
      '--> statement-breakpoint',
      'ALTER TABLE "b" DROP COLUMN "y";',
    ].join("\n")
    expect(kinds(sql)).toEqual(["drop_column", "drop_column"])
  })
})

describe("the safe shapes pass with no marker", () => {
  it("a nullable column with no constraint", () => {
    expect(kinds('ALTER TABLE "items" ADD COLUMN "notes" text;')).toEqual([])
  })

  it("NOT NULL with a default is the additive-then-required shape", () => {
    expect(kinds(`ALTER TABLE "items" ADD COLUMN "status" text NOT NULL DEFAULT 'DRAFT';`)).toEqual([])
  })

  it("SET NOT NULL where the migration already gives the column a default", () => {
    // The second release of the two-release rule: the code that writes the column has shipped, and
    // the default can go with it. A default in the same file is what makes this safe.
    const sql = [
      `ALTER TABLE "items" ALTER COLUMN "status" SET DEFAULT 'DRAFT';`,
      '--> statement-breakpoint',
      'ALTER TABLE "items" ALTER COLUMN "status" SET NOT NULL;',
    ].join("\n")
    expect(kinds(sql)).toEqual([])
  })

  it("comments and empty chunks are not statements", () => {
    const sql = [
      "-- a migration that only records something",
      '--> statement-breakpoint',
      "-- ALTER TABLE items DROP COLUMN legacy;",
    ].join("\n")
    expect(kinds(sql)).toEqual([])
  })
})

describe("the marker", () => {
  it("is read with its reason", () => {
    expect(compatMarker("-- migration-compat: the code that reads this column shipped in v0.7.2")).toBe(
      "the code that reads this column shipped in v0.7.2",
    )
  })

  it("is null when absent", () => {
    expect(compatMarker('ALTER TABLE "items" ADD COLUMN "notes" text;')).toBeNull()
  })

  it("carries nothing when the reason is empty, so an empty one is not an escape", () => {
    expect(compatMarker("-- migration-compat:")).toBeNull()
  })
})

describe("the real migrations", () => {
  const journal = JSON.parse(readFileSync(resolve(DRIZZLE_DIR, "meta/_journal.json"), "utf8")) as {
    entries: { tag: string }[]
  }

  /**
   * The columns each earlier journal entry creates, in journal order — the previous release's
   * schema, and therefore the columns it can write (#1909). Built once and reused by the sweeps
   * below so a CHECK or UNIQUE on an already-existing column is judged against the real journal
   * rather than against a hand-kept list.
   */
  const earlierColumnsByTag = new Map<string, Set<string>>()
  {
    const earlier = new Set<string>()
    for (const { tag } of journal.entries) {
      earlierColumnsByTag.set(tag, new Set(earlier))
      const sql = readFileSync(resolve(DRIZZLE_DIR, `${tag}.sql`), "utf8")
      for (const key of columnsCreatedHere(sql)) earlier.add(key)
    }
  }

  it("every incompatible migration is either grandfathered or carries a reason", () => {
    const offenders: string[] = []
    for (const { tag } of journal.entries) {
      if (GRANDFATHERED[tag]) continue
      const sql = readFileSync(resolve(DRIZZLE_DIR, `${tag}.sql`), "utf8")
      const found = incompatibleStatements(sql, { earlierColumns: earlierColumnsByTag.get(tag) })
      if (found.length === 0) continue
      const reason = compatMarker(sql)
      if (!reason || reason.length < 10) {
        offenders.push(
          `${tag}: ${found.map((f) => `${f.kind} (${f.why})`).join("; ")}` +
            (reason ? ` — the marker's reason is too short to review: "${reason}"` : " — no `-- migration-compat: <reason>` marker"),
        )
      }
    }
    expect(offenders, "a migration the previous release cannot write through").toEqual([])
  })

  it("the grandfather list has no entry the journal does not contain", () => {
    const tags = new Set(journal.entries.map((e) => e.tag))
    expect(Object.keys(GRANDFATHERED).filter((tag) => !tags.has(tag))).toEqual([])
  })

  it("every grandfathered entry actually needed it, so the list cannot grow quietly", () => {
    // A tag in the list that no longer trips the rule is dead weight, and dead weight is how a frozen
    // list turns into a dumping ground.
    for (const tag of Object.keys(GRANDFATHERED)) {
      const sql = readFileSync(resolve(DRIZZLE_DIR, `${tag}.sql`), "utf8")
      expect(
        incompatibleStatements(sql, { earlierColumns: earlierColumnsByTag.get(tag) }).length,
        `${tag} is in the grandfather list`,
      ).toBeGreaterThan(0)
    }
  })

  it("each grandfather entry carries a reason a reviewer can read", () => {
    for (const [tag, reason] of Object.entries(GRANDFATHERED)) {
      expect(reason.length, tag).toBeGreaterThan(20)
    }
  })
})
