/**
 * Fails when the SQL migrations in packages/db/drizzle and the Drizzle schema disagree.
 *
 * `drizzle-kit generate` compares the schema against the last snapshot; it never reads the
 * SQL files. So a hand-written migration that omits a column, a foreign key or an index the
 * schema declares stays invisible until someone diffs the two by hand. This applies the whole
 * journal to an in-process Postgres (PGlite) and compares the result against the newest
 * snapshot, which is the schema's own statement of itself.
 *
 * What is compared, both directions, per table:
 *
 * - tables: present on both sides
 * - columns: presence, type, nullability, and whether a default exists at all
 * - primary keys: the ordered column list
 * - unique constraints: the column set
 * - foreign keys: local columns, referenced table, referenced columns, ON DELETE and ON UPDATE
 * - indexes that are not backing a primary key or unique constraint: ordered columns, uniqueness
 *
 * What is deliberately not compared, and why, so the scope is not read as wider than it is:
 *
 * - default *values* (a default's presence is compared, not its expression), because the snapshot
 *   and Postgres spell the same default differently often enough that a textual comparison would
 *   fail on correct trees; this is the largest hole and is tracked in #945
 * - index method (btree/hash/gin) and partial-index predicates, for the same reason: the predicate
 *   text is not comparable without a normaliser; tracked in #945
 * - expression indexes are matched by name only, on both sides; tracked in #945
 * - check constraints and enums; tracked in #945
 *
 * Run with `pnpm --filter @avuny/db db:audit-schema`. Exits non-zero on any divergence.
 */
import { PGlite } from "@electric-sql/pglite"
import { readFileSync, readdirSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"

const here = dirname(fileURLToPath(import.meta.url))
const DRIZZLE = join(here, "..", "drizzle")
const META = join(DRIZZLE, "meta")

const journal = JSON.parse(readFileSync(join(META, "_journal.json"), "utf8"))
const snapshots = readdirSync(META).filter((f) => f.endsWith("_snapshot.json")).sort()
const snapshot = JSON.parse(readFileSync(join(META, snapshots[snapshots.length - 1]), "utf8"))

/** Postgres and Drizzle spell the same type differently; compare one spelling. */
function normalizeType(type) {
  if (!type) return ""
  let s = String(type).toLowerCase().trim()
  s = s.replace(/^serial$/, "integer").replace(/^bigserial$/, "bigint").replace(/^smallserial$/, "smallint")
  s = s.replace(/^varchar/, "character varying")
  s = s.replace(/^char(?!acter)/, "character")
  s = s.replace(/^int4$|^int$/, "integer").replace(/^int8$/, "bigint").replace(/^int2$/, "smallint")
  s = s.replace(/^bool$/, "boolean").replace(/^float8$/, "double precision").replace(/^float4$/, "real")
  s = s.replace(/^timestamp$/, "timestamp without time zone")
  s = s.replace(/^timestamptz/, "timestamp with time zone")
  s = s.replace(/\s+/g, " ")
  s = s.replace(/\s+\(/g, "(")
  s = s.replace(/\(([^)]*)\)/g, (_, inner) => "(" + inner.replace(/\s+/g, "") + ")")
  s = s.replace(/^(timestamp|time)\(([^)]*)\)$/, "$1($2) without time zone")
  return s
}

const db = new PGlite()
let applied = 0
for (const entry of journal.entries) {
  const sql = readFileSync(join(DRIZZLE, entry.tag + ".sql"), "utf8")
  for (const chunk of sql.split("--> statement-breakpoint")) {
    const statement = chunk.trim()
    if (!statement) continue
    await db.exec(statement + ";")
    applied++
  }
}

const columns = (await db.query(`
  select c.relname as tbl, a.attname as col, format_type(a.atttypid, a.atttypmod) as typ,
         a.attnotnull as notnull, pg_get_expr(d.adbin, d.adrelid) as def
  from pg_attribute a
  join pg_class c on c.oid = a.attrelid
  join pg_namespace n on n.oid = c.relnamespace
  left join pg_attrdef d on d.adrelid = a.attrelid and d.adnum = a.attnum
  where n.nspname = 'public' and c.relkind = 'r' and a.attnum > 0 and not a.attisdropped`)).rows
const foreignKeys = (await db.query(`
  select c.relname as tbl, con.conname as name,
         (select array_agg(a.attname order by k.ord) from unnest(con.conkey) with ordinality k(attnum, ord)
            join pg_attribute a on a.attrelid = con.conrelid and a.attnum = k.attnum) as cols,
         cf.relname as reftbl,
         (select array_agg(a.attname order by k.ord) from unnest(con.confkey) with ordinality k(attnum, ord)
            join pg_attribute a on a.attrelid = con.confrelid and a.attnum = k.attnum) as refcols,
         con.confdeltype as del, con.confupdtype as upd
  from pg_constraint con
  join pg_class c on c.oid = con.conrelid
  join pg_class cf on cf.oid = con.confrelid
  join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public' and con.contype = 'f'`)).rows
const constraints = (await db.query(`
  select c.relname as tbl, con.conname as name, con.contype as kind,
         (select array_agg(a.attname order by k.ord) from unnest(con.conkey) with ordinality k(attnum, ord)
            join pg_attribute a on a.attrelid = con.conrelid and a.attnum = k.attnum) as cols
  from pg_constraint con
  join pg_class c on c.oid = con.conrelid
  join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public' and con.contype in ('p', 'u')`)).rows
const constraintIndexes = new Set((await db.query(`
  select conindid::regclass::text as idx from pg_constraint
  where contype in ('p', 'u', 'x') and connamespace = 'public'::regnamespace`)).rows.map((r) => r.idx))
const indexes = (await db.query(`
  select c.relname as tbl, i.relname as name, ix.indkey::int2[] as keys, ix.indisunique as uniq,
         (select array_agg(a.attname order by k.ord) from unnest(ix.indkey::int2[]) with ordinality k(attnum, ord)
            join pg_attribute a on a.attrelid = c.oid and a.attnum = k.attnum) as cols
  from pg_index ix
  join pg_class i on i.oid = ix.indexrelid
  join pg_class c on c.oid = ix.indrelid
  join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public' and c.relkind = 'r'`)).rows

const fkAction = { a: "no action", r: "restrict", c: "cascade", n: "set null", d: "set default" }

const dbColumns = {}
for (const row of columns) (dbColumns[row.tbl] ||= {})[row.col] = row
const dbForeignKeys = {}
for (const row of foreignKeys) (dbForeignKeys[row.tbl] ||= []).push(row)
const dbPrimaryKeys = {}
const dbUniqueConstraints = {}
for (const row of constraints) {
  if (row.kind === "p") (dbPrimaryKeys[row.tbl] ||= []).push(row)
  else (dbUniqueConstraints[row.tbl] ||= []).push(row)
}
const dbIndexes = {}
for (const row of indexes) {
  if (constraintIndexes.has(row.name)) continue
  ;(dbIndexes[row.tbl] ||= []).push({ ...row, hasExpression: row.keys.includes(0) })
}

const indexColumns = (index) =>
  (index.columns || [])
    .map((c) => (typeof c === "string" ? c : c.isExpression ? null : c.expression))
    .filter(Boolean)
    .join(",")

const sortedColumns = (list) => (list || []).slice().sort().join(",")

const divergences = []
const add = (table, kind, detail) => divergences.push({ table, kind, detail })
const snapshotTables = {}
for (const [key, value] of Object.entries(snapshot.tables || {})) snapshotTables[key.replace(/^public\./, "")] = value

for (const [table, definition] of Object.entries(snapshotTables)) {
  const tableColumns = dbColumns[table]
  if (!tableColumns) {
    add(table, "missing-table", "declared in the schema, no table is created by the migrations")
    continue
  }
  const snapshotColumns = definition.columns || {}
  for (const [name, column] of Object.entries(snapshotColumns)) {
    const actual = tableColumns[name]
    if (!actual) {
      add(table, "missing-column", name + " is declared in the schema and absent from the migrations")
      continue
    }
    if (normalizeType(column.type) !== normalizeType(actual.typ)) {
      add(table, "type", name + ": schema " + normalizeType(column.type) + ", database " + normalizeType(actual.typ))
    }
    const schemaNotNull = Boolean(column.notNull) || Boolean(column.primaryKey)
    if (schemaNotNull !== Boolean(actual.notnull)) {
      add(table, "nullability", name + ": schema notNull=" + schemaNotNull + ", database notNull=" + actual.notnull)
    }
    // bigserial/serial carry an implicit sequence default in Postgres and none in the snapshot.
    const serial = /serial/.test(String(column.type))
    if (!serial && (column.default === undefined) !== (actual.def === null)) {
      add(table, "default", name + ": schema default=" + column.default + ", database default=" + actual.def)
    }
  }
  for (const name of Object.keys(tableColumns)) {
    if (!(name in snapshotColumns)) add(table, "extra-column", name + " exists in the migrations and not in the schema")
  }

  // Primary key: the ordered column list, on both sides.
  // Drizzle writes composite primary keys under `compositePrimaryKeys`; newer versions use `primaryKeys`.
  const declaredPk = Object.values(definition.primaryKeys || definition.compositePrimaryKeys || {}).map((pk) =>
    (pk.columns || []).join(",")
  )
  const singleColumnPk = Object.entries(snapshotColumns)
    .filter(([, column]) => column.primaryKey)
    .map(([name]) => name)
  const schemaPk = (declaredPk.length ? declaredPk : singleColumnPk.length ? [singleColumnPk.join(",")] : []).sort()
  const actualPk = (dbPrimaryKeys[table] || []).map((pk) => (pk.cols || []).join(",")).sort()
  if (schemaPk.join("|") !== actualPk.join("|")) {
    add(table, "primary-key", "schema (" + (schemaPk.join(" | ") || "none") + "), database (" + (actualPk.join(" | ") || "none") + ")")
  }

  // Unique constraints: the column set, both directions. Names are not compared.
  const schemaUnique = Object.values(definition.uniqueConstraints || {})
    .map((u) => sortedColumns(u.columns))
    .sort()
  const actualUnique = (dbUniqueConstraints[table] || []).map((u) => sortedColumns(u.cols)).sort()
  for (const cols of schemaUnique) {
    if (!actualUnique.includes(cols)) {
      add(table, "missing-unique", "(" + cols + ") is declared in the schema and absent from the migrations")
    }
  }
  for (const cols of actualUnique) {
    if (!schemaUnique.includes(cols)) {
      add(table, "extra-unique", "(" + cols + ") exists in the migrations and not in the schema")
    }
  }

  // Foreign keys: local columns, referenced table, referenced columns, and both actions.
  const declaredForeignKeys = Object.values(definition.foreignKeys || {})
  const actualForeignKeys = dbForeignKeys[table] || []
  const sameFk = (declared, actual) =>
    sortedColumns(declared.columnsFrom) === sortedColumns(actual.cols) &&
    declared.tableTo === actual.reftbl &&
    sortedColumns(declared.columnsTo) === sortedColumns(actual.refcols) &&
    (declared.onDelete || "no action") === (fkAction[actual.del] || actual.del) &&
    (declared.onUpdate || "no action") === (fkAction[actual.upd] || actual.upd)
  const describe = (fk) =>
    "(" + (fk.columnsFrom || []).join(",") + ") -> " + fk.tableTo + "(" + (fk.columnsTo || []).join(",") + ")" +
    " on delete " + (fk.onDelete || "no action") + ", on update " + (fk.onUpdate || "no action")
  for (const fk of declaredForeignKeys) {
    if (!actualForeignKeys.some((a) => sameFk(fk, a))) {
      add(table, "missing-fk", describe(fk) + " is declared in the schema and absent from the migrations")
    }
  }
  for (const fk of actualForeignKeys) {
    if (!declaredForeignKeys.some((d) => sameFk(d, fk))) {
      add(table, "extra-fk",
        "(" + (fk.cols || []).join(",") + ") -> " + fk.reftbl + "(" + (fk.refcols || []).join(",") + ")" +
        " on delete " + (fkAction[fk.del] || fk.del) + ", on update " + (fkAction[fk.upd] || fk.upd) +
        " exists in the migrations and not in the schema")
    }
  }

  // Indexes that do not back a primary key or a unique constraint: ordered columns and uniqueness.
  const declaredIndexes = Object.values(definition.indexes || {})
  const actualIndexes = dbIndexes[table] || []
  for (const index of declaredIndexes) {
    const hasExpression = (index.columns || []).some((c) => c.isExpression)
    const cols = indexColumns(index)
    const found = hasExpression
      ? actualIndexes.some((a) => a.name === index.name)
      : actualIndexes.some(
          (a) =>
            !a.hasExpression &&
            (a.cols || []).join(",") === cols &&
            Boolean(a.uniq) === Boolean(index.isUnique)
        )
    if (!found) {
      add(table, "missing-index",
        (hasExpression ? index.name + " (expression index, matched by name)" : "(" + cols + ")" + (index.isUnique ? " unique" : "")) +
        " is declared in the schema and absent from the migrations")
    }
  }
  for (const index of actualIndexes) {
    if (index.hasExpression) continue
    const cols = (index.cols || []).join(",")
    const found = declaredIndexes.some(
      (d) =>
        !(d.columns || []).some((c) => c.isExpression) &&
        indexColumns(d) === cols &&
        Boolean(d.isUnique) === Boolean(index.uniq)
    )
    if (!found) add(table, "extra-index", "(" + cols + ")" + (index.uniq ? " unique" : "") + " exists in the migrations and not in the schema")
  }
}
for (const table of Object.keys(dbColumns)) {
  if (!(table in snapshotTables)) add(table, "extra-table", "created by the migrations and not declared in the schema")
}

console.log(
  "applied " + applied + " statements from " + journal.entries.length + " migrations, compared " +
    Object.keys(snapshotTables).length + " tables against " + snapshots[snapshots.length - 1]
)
if (divergences.length === 0) {
  console.log("no divergences between the migrations and the schema")
} else {
  for (const d of divergences) console.log("[" + d.kind + "] " + d.table + ": " + d.detail)
  console.error(divergences.length + " divergence(s) between the migrations and the schema")
  process.exitCode = 1
}
