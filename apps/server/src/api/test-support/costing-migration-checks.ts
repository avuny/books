/**
 * The checks the P1-04 rehearsal asserts (#1406).
 *
 * P1-04 is the costing migration applied to a database that already holds rows. It has never run:
 * every existing migration run starts from an empty schema, so `0037_inventory_costing_foundation`
 * has only ever been applied where there was nothing for its `NOT NULL` defaults or its foreign keys
 * to meet. These checks are what a rehearsal asserts once it has rows in place.
 *
 * What the migration does is read out of the migration's own SQL rather than restated here: a list
 * of columns copied into this file would be a second copy of the rule, and it would go stale the day
 * someone edits the migration. `parseAddedNotNullColumns` and `parseAddedForeignKeys` are pure, so
 * they are tested without a database.
 */
import { readFileSync } from "node:fs"
import { join } from "node:path"
import { sql, type Database } from "@avuny/db"
import { MIGRATIONS_DIR } from "./env.js"

export interface CheckResult {
  name: string
  ok: boolean
  detail: string
}

export interface AddedColumn {
  table: string
  column: string
}

export interface AddedForeignKey {
  name: string
  table: string
  /** Every column of the constraint, in constraint order: composite keys arrive as several. */
  columns: string[]
  refTable: string
  refColumns: string[]
}

/** `ALTER TABLE "t" ADD COLUMN "c" ... NOT NULL` - the columns that rewrite every existing row. */
export function parseAddedNotNullColumns(migrationSql: string): AddedColumn[] {
  const pattern = /ALTER TABLE "(\w+)" ADD COLUMN "(\w+)"([^;]*?)NOT NULL/g
  const out: AddedColumn[] = []
  for (const match of migrationSql.matchAll(pattern)) {
    out.push({ table: match[1] ?? "", column: match[2] ?? "" })
  }
  return out
}

/**
 * The foreign keys that touch the tables the migration alters, read from the catalog rather than
 * from the migration's text. Most of the constraints this migration adds are declared inline inside
 * its two `CREATE TABLE` statements, so a parser over `ALTER TABLE` alone would miss them, and a
 * hand-kept list would go stale. The catalog is the same source the database enforces from.
 *
 * One row per constraint, with its columns collected in constraint order. An earlier version of this
 * function unnested the columns and returned one row per column, which turned a composite key like
 * `(org_id, inventory_item_id, item_id) -> inventory_items(org_id, id, item_id)` into three separate
 * single-column keys - and then reported 810 phantom orphans on the rehearsal's own fixtures, because
 * `org_id -> inventory_items.org_id` matches nothing on its own. A composite key has to be checked as
 * a tuple, so the shape here is the tuple.
 */
export async function foreignKeysFor(db: Database, tables: string[]): Promise<AddedForeignKey[]> {
  const result = (await db.execute(sql`
    select c.conname as name,
           rel.relname as "table",
           string_agg(att.attname, ',' order by k.ord) as "columns",
           frel.relname as "refTable",
           string_agg(fatt.attname, ',' order by fk.ord) as "refColumns"
    from pg_constraint c
    join pg_class rel on rel.oid = c.conrelid
    join pg_class frel on frel.oid = c.confrelid
    join lateral unnest(c.conkey) with ordinality as k(attnum, ord) on true
    join lateral unnest(c.confkey) with ordinality as fk(attnum, ord) on fk.ord = k.ord
    join pg_attribute att on att.attrelid = c.conrelid and att.attnum = k.attnum
    join pg_attribute fatt on fatt.attrelid = c.confrelid and fatt.attnum = fk.attnum
    where c.contype = 'f'
      and rel.relname in (${sql.raw(tables.map((table) => `'${table.replace(/'/g, "''")}'`).join(", "))})
    group by c.conname, rel.relname, frel.relname
  `)) as unknown as { rows?: (Omit<AddedForeignKey, "columns" | "refColumns"> & { columns: string; refColumns: string })[] } | (Omit<AddedForeignKey, "columns" | "refColumns"> & { columns: string; refColumns: string })[]
  const rows = Array.isArray(result) ? result : (result.rows ?? [])
  // The column lists come back as one delimited string rather than an array: an array column would
  // need the driver to parse its type, and this check has to read the same on every driver it runs
  // through.
  return rows.map((row) => ({
    ...row,
    columns: String(row.columns).split(","),
    refColumns: String(row.refColumns).split(","),
  }))
}

/**
 * The orphans a foreign key would leave behind, as one tuple test.
 *
 * `is not null` on the row constructor means every column is non-null, which is the MATCH SIMPLE
 * rule: a row with any NULL in the key satisfies the constraint without a parent. Checking the
 * columns one at a time cannot express that, which is what the tuple form fixes.
 */
export function orphanQuery(fk: AddedForeignKey): string {
  const quoted = (name: string) => `"${name}"`
  const child = fk.columns.map((c) => `c.${quoted(c)}`).join(", ")
  const parent = fk.refColumns.map((c) => `p.${quoted(c)}`).join(", ")
  return (
    `select count(*)::int as n from ${quoted(fk.table)} c ` +
    `where (${child}) is not null ` +
    `and not exists (select 1 from "public".${quoted(fk.refTable)} p where (${parent}) = (${child}))`
  )
}

const migrationSql = (tag: string): string => readFileSync(join(MIGRATIONS_DIR, `${tag}.sql`), "utf8")

const count = async (db: Database, query: ReturnType<typeof sql>): Promise<number> => {
  const result = (await db.execute(query)) as unknown as
    | { rows?: { n: string | number }[] }
    | { n: string | number }[]
  const rows = Array.isArray(result) ? result : (result.rows ?? [])
  return Number(rows[0]?.n ?? 0)
}

/**
 * The rehearsal is only worth anything if it had rows to migrate. An empty database passes every
 * check below for the same reason it passes the current CI job: there was nothing to meet the
 * defaults or validate the foreign keys. Failing here is the difference between a rehearsal and a
 * second empty run.
 */
export async function checkLegacyRowsLoaded(
  db: Database,
  table: string = "inventory_cost_layers"
): Promise<CheckResult> {
  const n = await count(db, sql.raw(`select count(*)::int as n from "${table}"`))
  return {
    name: `legacy rows present in ${table}`,
    ok: n > 0,
    detail: n > 0 ? `${n} row(s)` : `no rows: the rehearsal would assert against an empty table`,
  }
}

/** Every row that existed before the column did has to carry a value, not a NULL. */
export async function checkNoNullsInAddedColumns(
  db: Database,
  tag: string
): Promise<CheckResult[]> {
  const columns = parseAddedNotNullColumns(migrationSql(tag))
  const out: CheckResult[] = []
  for (const { table, column } of columns) {
    const n = await count(db, sql.raw(`select count(*)::int as n from "${table}" where "${column}" is null`))
    out.push({
      name: `${table}.${column} not null`,
      ok: n === 0,
      detail: n === 0 ? "no NULLs" : `${n} row(s) with no value`,
    })
  }
  return out
}

/** A foreign key has to hold for the rows that were already there. */
export async function checkForeignKeysValidate(
  db: Database,
  tables: string[]
): Promise<CheckResult[]> {
  const keys = await foreignKeysFor(db, tables)
  const out: CheckResult[] = []
  for (const fk of keys) {
    const n = await count(db, sql.raw(orphanQuery(fk)))
    out.push({
      name: `fk ${fk.name} has no orphans`,
      ok: n === 0,
      detail:
        n === 0
          ? `${fk.table}(${fk.columns.join(", ")}) -> ${fk.refTable}(${fk.refColumns.join(", ")})`
          : `${n} orphan row(s)`,
    })
  }
  return out
}

/**
 * W7: legacy layers with value 0 are flagged for review rather than changed. The flag is set by the
 * readiness backfill (`inventory-costing.conversion.ts`), not by the migration, so this check runs
 * after that backfill and asserts the two counts agree.
 */
export async function checkLegacyZeroLayersFlagged(db: Database): Promise<CheckResult> {
  const zero = await count(
    db,
    sql`select count(*)::int as n from inventory_cost_layers
        where received_value = 0 and cost_source is null`
  )
  const flagged = await count(
    db,
    sql`select count(*)::int as n from inventory_cost_layers
        where received_value = 0 and cost_source is null and needs_review = true`
  )
  return {
    name: "legacy zero-value layers flagged for review",
    ok: zero === flagged,
    detail:
      zero === flagged
        ? `${flagged} layer(s), all flagged`
        : `${zero} legacy zero-value layer(s), ${flagged} flagged`,
  }
}

/** Everything above, in the order a rehearsal should report it. */
export async function runCostingMigrationChecks(
  db: Database,
  options: { tag?: string; tables?: string[] } = {}
): Promise<CheckResult[]> {
  const tag = options.tag ?? "0037_inventory_costing_foundation"
  const tables = options.tables ?? [
    "inventory_cost_pools",
    "inventory_cost_entries",
    "inventory_cost_layers",
    "inventory_cost_allocations",
    "inventory_adjustment_lines",
  ]
  return [
    await checkLegacyRowsLoaded(db),
    ...(await checkNoNullsInAddedColumns(db, tag)),
    ...(await checkForeignKeysValidate(db, tables)),
    await checkLegacyZeroLayersFlagged(db),
  ]
}
