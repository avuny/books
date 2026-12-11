/**
 * Mutation tests for audit-schema-drift.mjs (#945).
 *
 * Each test points the audit at a minimal fixture tree (one migration, one
 * snapshot, one table) through AUDIT_SCHEMA_DRIFT_DRIZZLE, then either runs
 * it unchanged (the baseline must pass) or mutates the SQL the way a
 * hand-written migration could drift from the schema, and expects the audit
 * to fail with the right divergence kind. The mutation is always on the SQL
 * side, because the bug class is a migration omitting or changing something
 * the schema declares.
 *
 * Run with `node --test packages/db/scripts/audit-schema-drift.test.mjs`
 * (also a step in the schema-drift CI job). No repo code is imported here;
 * the audit runs as a child process, exactly as CI runs it.
 */
import { test } from "node:test"
import assert from "node:assert/strict"
import { spawnSync } from "node:child_process"
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"

const here = dirname(fileURLToPath(import.meta.url))
const AUDIT = join(here, "audit-schema-drift.mjs")

const JOURNAL = {
  version: "7",
  dialect: "postgresql",
  entries: [{ idx: 0, version: "7", when: 1700000000000, tag: "0000_test", breakpoints: true }],
}

// The snapshot, in the drizzle-kit v7 shape the real snapshots use: enum
// column types are bare names with a typeSchema, check values and partial
// predicates are table-qualified, expression index columns carry the raw
// expression with isExpression true.
const SNAPSHOT = {
  id: "00000000-0000-0000-0000-000000000000",
  prevId: null,
  version: "7",
  dialect: "postgresql",
  tables: {
    "public.widgets": {
      checkConstraints: {
        ck_widget_score: { name: "ck_widget_score", value: '"widgets"."score" >= 0' },
      },
      columns: {
        id: { name: "id", type: "uuid", primaryKey: true, notNull: true, default: "gen_random_uuid()" },
        name: { name: "name", type: "text", primaryKey: false, notNull: true },
        code: { name: "code", type: "text", primaryKey: false, notNull: true },
        score: { name: "score", type: "integer", primaryKey: false, notNull: true, default: "0" },
        status: {
          name: "status",
          type: "thing_status",
          typeSchema: "public",
          primaryKey: false,
          notNull: true,
          default: "'DRAFT'",
        },
        tags: { name: "tags", type: "text[]", primaryKey: false, notNull: true, default: "'{}'::text[]" },
        created_at: { name: "created_at", type: "timestamp", primaryKey: false, notNull: true, default: "now()" },
      },
      compositePrimaryKeys: {},
      foreignKeys: {},
      indexes: {
        ux_widget_org_code: {
          columns: [
            { asc: true, expression: "name", isExpression: false, nulls: "last" },
            { asc: true, expression: 'lower("code")', isExpression: true, nulls: "last" },
          ],
          concurrently: false,
          isUnique: true,
          method: "btree",
          name: "ux_widget_org_code",
          with: {},
        },
        ix_widget_active_name: {
          columns: [{ asc: true, expression: "name", isExpression: false, nulls: "last" }],
          concurrently: false,
          isUnique: false,
          method: "btree",
          name: "ix_widget_active_name",
          where: '"widgets"."status" = \'ACTIVE\'',
          with: {},
        },
        ix_widget_tags: {
          columns: [{ asc: true, expression: "tags", isExpression: false, nulls: "last" }],
          concurrently: false,
          isUnique: false,
          method: "gin",
          name: "ix_widget_tags",
          with: {},
        },
      },
      isRLSEnabled: false,
      name: "widgets",
      policies: {},
      schema: "public",
      uniqueConstraints: {
        ux_widget_code: { name: "ux_widget_code", nullsNotDistinct: false, columns: ["code"] },
      },
    },
  },
  enums: {
    "public.thing_status": { name: "thing_status", schema: "public", values: ["DRAFT", "ACTIVE", "RETIRED"] },
  },
  schemas: {},
  sequences: {},
  roles: {},
  policies: {},
  views: {},
  _meta: { columns: {}, schemas: {}, tables: {} },
}

const SQL = `CREATE TYPE "public"."thing_status" AS ENUM('DRAFT', 'ACTIVE', 'RETIRED');
--> statement-breakpoint
CREATE TABLE "widgets" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"code" text NOT NULL,
	"score" integer DEFAULT 0 NOT NULL,
	"status" "public"."thing_status" DEFAULT 'DRAFT' NOT NULL,
	"tags" text[] DEFAULT '{}'::text[] NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "ck_widget_score" CHECK ("score" >= 0),
	CONSTRAINT "ux_widget_code" UNIQUE ("code")
);
--> statement-breakpoint
CREATE UNIQUE INDEX "ux_widget_org_code" ON "widgets" USING btree ("name", lower("code"));
--> statement-breakpoint
CREATE INDEX "ix_widget_active_name" ON "widgets" USING btree ("name") WHERE "status" = 'ACTIVE';
--> statement-breakpoint
CREATE INDEX "ix_widget_tags" ON "widgets" USING gin ("tags");
`

/** Write the fixture tree to a temp dir, run the audit against it, clean up. */
function runAudit(sql, snapshot = SNAPSHOT) {
  const dir = mkdtempSync(join(tmpdir(), "audit-schema-drift-"))
  try {
    const drizzle = join(dir, "drizzle")
    const meta = join(drizzle, "meta")
    mkdirSync(meta, { recursive: true })
    writeFileSync(join(meta, "_journal.json"), JSON.stringify(JOURNAL))
    writeFileSync(join(meta, "0000_snapshot.json"), JSON.stringify(snapshot))
    writeFileSync(join(drizzle, "0000_test.sql"), sql)
    const result = spawnSync(process.execPath, [AUDIT], {
      env: { ...process.env, AUDIT_SCHEMA_DRIFT_DRIZZLE: drizzle },
      encoding: "utf8",
      timeout: 120_000,
    })
    return { status: result.status, stdout: result.stdout || "", stderr: result.stderr || "" }
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}

/** Replace exactly the drifted fragment; fail loudly if it is not there. */
function mutate(from, to) {
  assert.ok(SQL.includes(from), "fixture SQL no longer contains " + JSON.stringify(from))
  // The replacement is a function, not a string: a fragment containing `$`
  // (for example the regex `'^[A-Z]+$'`) would otherwise be read as a
  // replacement pattern — `$'` inserts the rest of the SQL — and corrupt
  // the fixture.
  return SQL.replace(from, () => to)
}

/** The audit must fail, naming the kind and the object that drifted. */
function expectDivergence(result, kind, name) {
  assert.notEqual(result.status, 0, "audit should have failed but exited 0:\n" + result.stdout + result.stderr)
  assert.ok(result.stdout.includes("[" + kind + "]"), "expected [" + kind + "] in:\n" + result.stdout)
  assert.ok(result.stdout.includes(name), "expected " + name + " in:\n" + result.stdout)
}

/** The audit must pass: the two spellings compare equal. */
function expectEqual(result, label) {
  assert.equal(result.status, 0, label + " should compare equal but the audit failed:\n" + result.stdout + result.stderr)
}

/**
 * Replace the fixture check on both sides: the snapshot gets
 * `snapshotValue`, the SQL gets `sqlFragment`. Returns the audit result.
 * Used for the spelling pairs the normaliser must treat as equal — the
 * snapshot writes one spelling, Postgres deparses the other.
 */
function checkPair(snapshotValue, sqlFragment) {
  const snapshot = structuredClone(SNAPSHOT)
  snapshot.tables["public.widgets"].checkConstraints.ck_widget_score.value = snapshotValue
  // Replacement as a function: a fragment containing `$` (the regex test's
  // `'^[A-Z]+$'`) would otherwise be read as a replacement pattern.
  const sql = SQL.replace('CONSTRAINT "ck_widget_score" CHECK ("score" >= 0)', () => sqlFragment)
  assert.ok(sql !== SQL, "fixture SQL no longer contains the widget score check")
  return runAudit(sql, snapshot)
}

/** Add a jsonb column whose default is the same JSON with different spacing on each side. */
function jsonbDefaultPair(snapshotDefault, sqlDefault) {
  const snapshot = structuredClone(SNAPSHOT)
  snapshot.tables["public.widgets"].columns.meta = {
    name: "meta", type: "jsonb", primaryKey: false, notNull: true, default: snapshotDefault,
  }
  // Replacement as a function, as in checkPair: a default containing `$`
  // would otherwise be read as a replacement pattern.
  const sql = SQL.replace(
    '"created_at" timestamp DEFAULT now() NOT NULL,',
    () => '"created_at" timestamp DEFAULT now() NOT NULL,\n\t"meta" jsonb DEFAULT ' + sqlDefault + ' NOT NULL,',
  )
  assert.ok(sql !== SQL, "fixture SQL no longer contains the created_at column")
  return runAudit(sql, snapshot)
}

/**
 * A minimal business_applications table whose checks exist only in the SQL,
 * mirroring migration 0090: the schema declares no checks for the table,
 * so the audit skips those two by name (UNDECLARED_MIGRATION_CHECKS).
 */
function businessApplicationsPair() {
  const snapshot = structuredClone(SNAPSHOT)
  snapshot.tables["public.business_applications"] = {
    checkConstraints: {},
    columns: {
      id: { name: "id", type: "uuid", primaryKey: true, notNull: true, default: "gen_random_uuid()" },
      key: { name: "key", type: "text", primaryKey: false, notNull: true },
      status: { name: "status", type: "text", primaryKey: false, notNull: true, default: "'active'" },
    },
    compositePrimaryKeys: {},
    foreignKeys: {},
    indexes: {},
    isRLSEnabled: false,
    name: "business_applications",
    policies: {},
    schema: "public",
    uniqueConstraints: {},
  }
  const sql = SQL + `
--> statement-breakpoint
CREATE TABLE "business_applications" (
\t"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
\t"key" text NOT NULL,
\t"status" text DEFAULT 'active' NOT NULL,
\tCONSTRAINT "ck_business_applications_status" CHECK (status IN ('active', 'archived', 'retired')),
\tCONSTRAINT "ck_business_applications_key_format" CHECK (key ~ '^[a-z][a-z0-9-]*$')
);
`
  return runAudit(sql, snapshot)
}

test("baseline: the fixture SQL matches the fixture snapshot", () => {
  const result = runAudit(SQL)
  assert.equal(result.status, 0, "baseline audit failed:\n" + result.stdout + result.stderr)
  assert.ok(result.stdout.includes("compared 1 tables"), "fixture was not read:\n" + result.stdout)
  assert.ok(result.stdout.includes("no divergences between the migrations and the schema"))
})

test("unique name: constraint renamed in the SQL, same columns (#1264)", () => {
  expectDivergence(
    runAudit(mutate('CONSTRAINT "ux_widget_code" UNIQUE', 'CONSTRAINT "ux_widgets_code" UNIQUE')),
    "unique-name",
    "ux_widgets_code",
  )
})

test("default value: score default 0 changed to 1 in the SQL", () => {
  expectDivergence(runAudit(mutate("DEFAULT 0 NOT NULL", "DEFAULT 1 NOT NULL")), "default-value", "score")
})

test("index method: gin index on tags rewritten as btree in the SQL", () => {
  expectDivergence(runAudit(mutate('USING gin ("tags")', 'USING btree ("tags")')), "index-method", "ix_widget_tags")
})

test("index predicate: partial index WHERE ACTIVE changed to RETIRED in the SQL", () => {
  expectDivergence(
    runAudit(mutate(`WHERE "status" = 'ACTIVE'`, `WHERE "status" = 'RETIRED'`)),
    "index-predicate",
    "ix_widget_active_name",
  )
})

test("expression index: lower(code) changed to lower(name) in the SQL", () => {
  expectDivergence(runAudit(mutate('lower("code")', 'lower("name")')), "missing-index", "ux_widget_org_code")
})

test("check constraint: score >= 0 changed to score >= 18 in the SQL", () => {
  expectDivergence(runAudit(mutate('CHECK ("score" >= 0)', 'CHECK ("score" >= 18)')), "missing-check", "ck_widget_score")
})

test("enum values: RETIRED omitted from the enum in the SQL", () => {
  expectDivergence(
    runAudit(mutate("AS ENUM('DRAFT', 'ACTIVE', 'RETIRED')", "AS ENUM('DRAFT', 'ACTIVE')")),
    "enum-values",
    "thing_status",
  )
})

test("check spelling: BETWEEN in the snapshot equals >= AND <= in the SQL", () => {
  expectEqual(
    checkPair(
      'char_length("widgets"."name") between 1 and 100',
      `CONSTRAINT "ck_widget_score" CHECK ((char_length(name) >= 1) AND (char_length(name) <= 100))`,
    ),
    "BETWEEN vs >= AND <=",
  )
})

test("check spelling: BETWEEN bounds that differ still fail", () => {
  expectDivergence(
    checkPair(
      'char_length("widgets"."name") between 1 and 100',
      `CONSTRAINT "ck_widget_score" CHECK ((char_length(name) >= 1) AND (char_length(name) <= 99))`,
    ),
    "missing-check",
    "ck_widget_score",
  )
})

test("check spelling: IN in the snapshot equals = ANY (ARRAY[...]) in the SQL", () => {
  expectEqual(
    checkPair(
      '"widgets"."status" in (\'DRAFT\', \'ACTIVE\')',
      `CONSTRAINT "ck_widget_score" CHECK (status = ANY (ARRAY['DRAFT'::thing_status, 'ACTIVE'::thing_status]))`,
    ),
    "IN vs = ANY (ARRAY[...])",
  )
})

test("check spelling: an IN element that differs still fails", () => {
  expectDivergence(
    checkPair(
      '"widgets"."status" in (\'DRAFT\', \'ACTIVE\')',
      `CONSTRAINT "ck_widget_score" CHECK (status = ANY (ARRAY['DRAFT'::thing_status]))`,
    ),
    "missing-check",
    "ck_widget_score",
  )
})

test("check spelling: LIKE in the snapshot equals ~~ in the SQL", () => {
  expectEqual(
    checkPair(
      '"widgets"."code" like \'W-%\'',
      `CONSTRAINT "ck_widget_score" CHECK (code ~~ 'W-%'::text)`,
    ),
    "LIKE vs ~~",
  )
})

test("check spelling: table-qualified columns and grouping parentheses around IS NULL compare equal", () => {
  expectEqual(
    checkPair(
      '("widgets"."name" is not null and "widgets"."score" >= 0)',
      `CONSTRAINT "ck_widget_score" CHECK (((name IS NOT NULL) AND (score >= 0)))`,
    ),
    "qualified columns and IS NULL parentheses",
  )
})

test("check spelling: COALESCE with numeric casts compares equal", () => {
  expectEqual(
    checkPair(
      'COALESCE("widgets"."score", 0) >= 0',
      `CONSTRAINT "ck_widget_score" CHECK ((COALESCE(score, (0)::numeric) >= (0)::numeric))`,
    ),
    "COALESCE with (0)::numeric",
  )
})

test("check spelling: a regex ~ with a cast compares equal", () => {
  expectEqual(
    checkPair(
      '"widgets"."code" ~ \'^[A-Z]+$\'',
      `CONSTRAINT "ck_widget_score" CHECK ((code ~ '^[A-Z]+$'::text))`,
    ),
    "regex ~ with a cast",
  )
})

test("check spelling: NOT BETWEEN in the snapshot equals < OR > in the SQL", () => {
  expectEqual(
    checkPair(
      '"widgets"."score" not between 18 and 65',
      `CONSTRAINT "ck_widget_score" CHECK ((score < 18) OR (score > 65))`,
    ),
    "NOT BETWEEN vs < OR >",
  )
})

test("check spelling: a one-element IN list in the snapshot equals = in the SQL", () => {
  expectEqual(
    checkPair(
      '"widgets"."status" in (\'DRAFT\')',
      `CONSTRAINT "ck_widget_score" CHECK (status = 'DRAFT'::thing_status)`,
    ),
    "one-element IN vs =",
  )
})

test("check spelling: a one-element IN list whose element differs still fails", () => {
  expectDivergence(
    checkPair(
      '"widgets"."status" in (\'DRAFT\')',
      `CONSTRAINT "ck_widget_score" CHECK (status = 'ACTIVE'::thing_status)`,
    ),
    "missing-check",
    "ck_widget_score",
  )
})

test("check spelling: a negative quoted number in the SQL equals a bare -1 in the snapshot", () => {
  expectEqual(
    checkPair(
      '"widgets"."score" >= -1',
      `CONSTRAINT "ck_widget_score" CHECK (score >= '-1'::integer)`,
    ),
    "quoted '-1' vs bare -1",
  )
})

test("check spelling: position(x in y) in the snapshot equals POSITION((x) IN (y)) in the SQL", () => {
  expectEqual(
    checkPair(
      'position(\'/\' in "widgets"."code") = 0',
      `CONSTRAINT "ck_widget_score" CHECK ((POSITION(('/'::text) IN (code)) = 0))`,
    ),
    "position IN separator vs POSITION",
  )
})

test("check spelling: a position value that differs still fails", () => {
  expectDivergence(
    checkPair(
      'position(\'/\' in "widgets"."code") = 0',
      `CONSTRAINT "ck_widget_score" CHECK ((POSITION(('/'::text) IN (code)) = 1))`,
    ),
    "missing-check",
    "ck_widget_score",
  )
})

test("default value: JSON spacing in a jsonb default compares equal", () => {
  expectEqual(
    jsonbDefaultPair('\'{"mode":"NONE"}\'::jsonb', '\'{"mode": "NONE"}\'::jsonb'),
    "JSON default spacing",
  )
})

test("check exclusion: migration-only checks the schema does not declare are skipped by name", () => {
  const result = businessApplicationsPair()
  assert.equal(result.status, 0, "excluded checks should not fail the audit:\n" + result.stdout + result.stderr)
  assert.ok(result.stdout.includes("compared 2 tables"), "fixture was not read:\n" + result.stdout)
})

test("check exclusion: a migration-only check on another table still fails", () => {
  expectDivergence(
    runAudit(mutate(
      'CONSTRAINT "ck_widget_score" CHECK ("score" >= 0)',
      'CONSTRAINT "ck_widget_score" CHECK ("score" >= 0),\n\tCONSTRAINT "ck_widget_extra" CHECK ("score" < 100)',
    )),
    "extra-check",
    "ck_widget_extra",
  )
})
