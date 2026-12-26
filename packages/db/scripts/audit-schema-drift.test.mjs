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

/** Write an arbitrary fixture tree and run the audit with extra arguments. */
function runAuditTree({ sql = {}, meta = {}, journal = JOURNAL, args = [] }) {
  const dir = mkdtempSync(join(tmpdir(), "audit-schema-drift-"))
  try {
    const drizzle = join(dir, "drizzle")
    const metaDir = join(drizzle, "meta")
    mkdirSync(metaDir, { recursive: true })
    writeFileSync(join(metaDir, "_journal.json"), JSON.stringify(journal))
    for (const [name, value] of Object.entries(meta)) writeFileSync(join(metaDir, name), JSON.stringify(value))
    for (const [name, value] of Object.entries(sql)) writeFileSync(join(drizzle, name), value)
    const result = spawnSync(process.execPath, [AUDIT, ...args], {
      env: { ...process.env, AUDIT_SCHEMA_DRIFT_DRIZZLE: drizzle },
      encoding: "utf8",
      timeout: 120_000,
    })
    return { status: result.status, stdout: result.stdout || "", stderr: result.stderr || "" }
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}

/**
 * The same fixture split across two migrations: 0000 builds the table without
 * `score`, 0001 adds the column, the check and the indexes. Both phases land in
 * the same empty PGlite in journal order, so applying them split and applying
 * them whole reach the same schema by construction - the split cannot diverge
 * from from-scratch, and these tests do not claim it can. What they cover is the
 * split itself: tag resolution, the no-op notice, and the loud failure on an
 * unknown tag.
 */
const SPLIT_JOURNAL = {
  version: "7",
  dialect: "postgresql",
  entries: [
    { idx: 0, version: "7", when: 1700000000000, tag: "0000_test", breakpoints: true },
    { idx: 1, version: "7", when: 1700000001000, tag: "0001_add_score", breakpoints: true },
  ],
}
const SPLIT_0000 = `CREATE TYPE "public"."thing_status" AS ENUM('DRAFT', 'ACTIVE', 'RETIRED');
--> statement-breakpoint
CREATE TABLE "widgets" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"code" text NOT NULL,
	"status" "public"."thing_status" DEFAULT 'DRAFT' NOT NULL,
	"tags" text[] DEFAULT '{}'::text[] NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "ux_widget_code" UNIQUE ("code")
);
`
const SPLIT_0001 = `ALTER TABLE "widgets" ADD COLUMN "score" integer DEFAULT 0 NOT NULL;
--> statement-breakpoint
ALTER TABLE "widgets" ADD CONSTRAINT "ck_widget_score" CHECK ("score" >= 0);
--> statement-breakpoint
CREATE UNIQUE INDEX "ux_widget_org_code" ON "widgets" USING btree ("name", lower("code"));
--> statement-breakpoint
CREATE INDEX "ix_widget_active_name" ON "widgets" USING btree ("name") WHERE "status" = 'ACTIVE';
--> statement-breakpoint
CREATE INDEX "ix_widget_tags" ON "widgets" USING gin ("tags");
`
const SPLIT_TREE = {
  sql: { "0000_test.sql": SPLIT_0000, "0001_add_score.sql": SPLIT_0001 },
  meta: { "0000_snapshot.json": SNAPSHOT, "0001_snapshot.json": SNAPSHOT },
  journal: SPLIT_JOURNAL,
}

test("--from: the pending migrations apply on top of the baseline and compare clean", () => {
  const result = runAuditTree({ ...SPLIT_TREE, args: ["--from", "0000"] })
  assert.equal(result.status, 0, "the split run should compare clean:\n" + result.stdout + result.stderr)
  assert.ok(result.stdout.includes("journal split at"), "expected the split line in:\n" + result.stdout)
  assert.ok(result.stdout.includes("0000_test"), "expected the baseline tag in:\n" + result.stdout)
})

test("--from: the same tree still passes from scratch, so the test above measures the baseline path", () => {
  const result = runAuditTree(SPLIT_TREE)
  assert.equal(result.status, 0, "from-scratch on the split fixture should pass:\n" + result.stdout + result.stderr)
  assert.ok(!result.stdout.includes("journal split at"), "no split line without --from:\n" + result.stdout)
})

test("--from: the baseline tag can be given as a full tag instead of an index", () => {
  const result = runAuditTree({ ...SPLIT_TREE, args: ["--from", "0000_test"] })
  assert.equal(result.status, 0, "a full tag should resolve the same baseline:\n" + result.stdout + result.stderr)
})

test("--from: an unknown baseline fails and says what it matched", () => {
  const result = runAuditTree({ ...SPLIT_TREE, args: ["--from", "9999"] })
  assert.equal(result.status, 1, "an unknown --from should fail:\n" + result.stdout + result.stderr)
  assert.ok(result.stderr.includes("matched 0 journal entries"), "expected the match count in:\n" + result.stderr)
})

test("--from: a baseline that is the last entry says so instead of implying an upgrade ran", () => {
  const result = runAuditTree({ ...SPLIT_TREE, args: ["--from", "0001"] })
  assert.equal(result.status, 0, "a no-op split should still compare:\n" + result.stdout + result.stderr)
  assert.ok(result.stdout.includes("no pending migrations after 0001_add_score"), "expected the no-op notice in:\n" + result.stdout)
})

test("--from: a missing value fails rather than falling back to from-scratch", () => {
  const result = runAuditTree({ ...SPLIT_TREE, args: ["--from"] })
  assert.equal(result.status, 1, "--from with no value should fail:\n" + result.stdout + result.stderr)
  assert.ok(result.stderr.includes("--from needs a value"), "expected the usage message in:\n" + result.stderr)
})

/**
 * The case the populated rehearsal exists for, and the one the from-scratch run
 * cannot see: a migration that adds a NOT NULL column with no default. On an
 * empty table it succeeds; on a table with rows it fails. The pair below is the
 * proof that --seed-touched can fail in the direction it is meant to cover -
 * same tree, same head, different answer because one run has rows.
 */
const DIVERGENCE_JOURNAL = {
  version: "7",
  dialect: "postgresql",
  entries: [
    { idx: 0, version: "7", when: 1700000000000, tag: "0000_test", breakpoints: true },
    { idx: 1, version: "7", when: 1700000001000, tag: "0001_require_score", breakpoints: true },
  ],
}
const DIVERGENCE_0000 = `CREATE TABLE "widgets" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL
);
`
const DIVERGENCE_0001 = `ALTER TABLE "widgets" ADD COLUMN "score" integer NOT NULL;
`
const DIVERGENCE_SNAPSHOT = {
  id: "00000000-0000-0000-0000-000000000001",
  prevId: null,
  version: "7",
  dialect: "postgresql",
  tables: {
    "public.widgets": {
      name: "widgets",
      schema: "",
      columns: {
        id: { name: "id", type: "uuid", primaryKey: true, notNull: true, default: "gen_random_uuid()" },
        name: { name: "name", type: "text", primaryKey: false, notNull: true },
        score: { name: "score", type: "integer", primaryKey: false, notNull: true },
      },
      indexes: {},
      foreignKeys: {},
      compositePrimaryKeys: {},
      uniqueConstraints: {},
      checkConstraints: {},
    },
  },
  enums: {},
}
const DIVERGENCE_TREE = {
  sql: { "0000_test.sql": DIVERGENCE_0000, "0001_require_score.sql": DIVERGENCE_0001 },
  meta: { "0000_snapshot.json": DIVERGENCE_SNAPSHOT, "0001_snapshot.json": DIVERGENCE_SNAPSHOT },
  journal: DIVERGENCE_JOURNAL,
}

test("--seed-touched: a NOT NULL column with no default passes on an empty table and fails on a populated one", () => {
  const empty = runAuditTree({ ...DIVERGENCE_TREE, args: ["--from", "0000"] })
  assert.equal(empty.status, 0, "the empty baseline path should still pass:\n" + empty.stdout + empty.stderr)
  assert.ok(!empty.stdout.includes("populated rehearsal"), "no seeding without the flag:\n" + empty.stdout)

  const populated = runAuditTree({ ...DIVERGENCE_TREE, args: ["--from", "0000", "--seed-touched"] })
  assert.notEqual(
    populated.status,
    0,
    "the populated path must fail where the empty path passes, or the rehearsal proves nothing:\n" +
      populated.stdout +
      populated.stderr
  )
  assert.ok(
    populated.stdout.includes("populated rehearsal: 1 of 1 touched tables hold rows"),
    "expected the seed to reach the one touched table:\n" + populated.stdout
  )
})

test("--seed-touched: from scratch the same tree still passes, so the failure above is the rows", () => {
  const result = runAuditTree(DIVERGENCE_TREE)
  assert.equal(result.status, 0, "from-scratch on the divergence fixture should pass:\n" + result.stdout + result.stderr)
})

test("--seed-touched: refused without a baseline, because there is nothing to populate", () => {
  const result = runAuditTree({ ...DIVERGENCE_TREE, args: ["--seed-touched"] })
  assert.equal(result.status, 1, "--seed-touched without --from should fail:\n" + result.stdout + result.stderr)
  assert.ok(result.stderr.includes("needs --from"), "expected the usage message in:\n" + result.stderr)
})

test("--seed-touched: a branch with no pending migration passes and says why", () => {
  // Once main carries the newest journal entry, a code-only PR has nothing
  // pending, so the populated run would repeat the from-scratch run. Failing on
  // an empty set made every such PR red, which is what this covers.
  const result = runAuditTree({ ...DIVERGENCE_TREE, args: ["--from", "0001", "--seed-touched"] })
  assert.equal(result.status, 0, "no pending migrations should pass:\n" + result.stdout + result.stderr)
  assert.ok(
    result.stdout.includes("nothing to rehearse"),
    "the log should say why the populated run was skipped:\n" + result.stdout
  )
  assert.ok(
    !result.stdout.includes("populated rehearsal"),
    "no seeding when there is nothing pending:\n" + result.stdout
  )
})

/**
 * A pending set that only creates new tables (#1307: 0131 creates
 * operational_branches and touches no baseline table, by design) has no
 * baseline rows to rehearse against, so --seed-touched skips with a stated
 * reason instead of failing as vacuous. The pair below is the proof the
 * skip is narrow: the same shape plus a DROP of a baseline table still
 * fails, because that is a pending migration acting on existing data.
 */
const NEW_TABLE_JOURNAL = {
  version: "7",
  dialect: "postgresql",
  entries: [
    { idx: 0, version: "7", when: 1700000000000, tag: "0000_test", breakpoints: true },
    { idx: 1, version: "7", when: 1700000001000, tag: "0001_add_gadgets", breakpoints: true },
  ],
}
const NEW_TABLE_0000 = `CREATE TABLE "widgets" (
\t"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
\t"name" text NOT NULL
);
`
const NEW_TABLE_0001 = `CREATE TABLE "gadgets" (
\t"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
\t"name" text NOT NULL,
\t"widget_id" uuid,
\tCONSTRAINT "gadgets_widget_id_widgets_id_fk" FOREIGN KEY ("widget_id") REFERENCES "public"."widgets"("id") ON DELETE no action ON UPDATE no action
);
--> statement-breakpoint
ALTER TABLE "gadgets" ADD COLUMN "code" text;
--> statement-breakpoint
CREATE INDEX "ix_gadgets_name" ON "gadgets" USING btree ("name");
`
const NEW_TABLE_SNAPSHOT = {
  id: "00000000-0000-0000-0000-000000000003",
  prevId: null,
  version: "7",
  dialect: "postgresql",
  tables: {
    "public.widgets": {
      name: "widgets",
      schema: "",
      columns: {
        id: { name: "id", type: "uuid", primaryKey: true, notNull: true, default: "gen_random_uuid()" },
        name: { name: "name", type: "text", primaryKey: false, notNull: true },
      },
      indexes: {},
      foreignKeys: {},
      compositePrimaryKeys: {},
      uniqueConstraints: {},
      checkConstraints: {},
    },
    "public.gadgets": {
      name: "gadgets",
      schema: "",
      columns: {
        id: { name: "id", type: "uuid", primaryKey: true, notNull: true, default: "gen_random_uuid()" },
        name: { name: "name", type: "text", primaryKey: false, notNull: true },
        code: { name: "code", type: "text", primaryKey: false, notNull: false },
        widget_id: { name: "widget_id", type: "uuid", primaryKey: false, notNull: false },
      },
      indexes: {
        ix_gadgets_name: {
          name: "ix_gadgets_name",
          columns: [{ expression: "name", isExpression: false, asc: true, nulls: "last" }],
          isUnique: false,
          method: "btree",
          concurrently: false,
          with: {},
        },
      },
      foreignKeys: {
        gadgets_widget_id_widgets_id_fk: {
          name: "gadgets_widget_id_widgets_id_fk",
          tableFrom: "gadgets",
          tableTo: "widgets",
          columnsFrom: ["widget_id"],
          columnsTo: ["id"],
          onDelete: "no action",
          onUpdate: "no action",
        },
      },
      compositePrimaryKeys: {},
      uniqueConstraints: {},
      checkConstraints: {},
    },
  },
  enums: {},
}
const NEW_TABLE_TREE = {
  sql: { "0000_test.sql": NEW_TABLE_0000, "0001_add_gadgets.sql": NEW_TABLE_0001 },
  meta: { "0000_snapshot.json": NEW_TABLE_SNAPSHOT, "0001_snapshot.json": NEW_TABLE_SNAPSHOT },
  journal: NEW_TABLE_JOURNAL,
}

test("--seed-touched: a new-table-only pending migration passes and says why", () => {
  const result = runAuditTree({ ...NEW_TABLE_TREE, args: ["--from", "0000", "--seed-touched"] })
  assert.equal(
    result.status,
    0,
    "creating a table that holds no baseline rows is not a vacuous rehearsal:\n" +
      result.stdout +
      result.stderr
  )
  assert.ok(
    result.stdout.includes("populated rehearsal skipped: pending migrations only create new table(s) gadgets"),
    "the log should name the new table and why the rehearsal was skipped:\n" + result.stdout
  )
})

test("--seed-touched: a new table plus a dropped baseline table still fails as vacuous", () => {
  const result = runAuditTree({
    ...NEW_TABLE_TREE,
    sql: {
      "0000_test.sql": NEW_TABLE_0000,
      "0001_add_gadgets.sql": NEW_TABLE_0001 + '--> statement-breakpoint\nDROP TABLE "widgets";\n',
    },
    args: ["--from", "0000", "--seed-touched"],
  })
  assert.equal(
    result.status,
    1,
    "the new-table skip must not cover a pending migration that acts on a baseline table:\n" +
      result.stdout +
      result.stderr
  )
  assert.ok(result.stderr.includes("vacuous"), "expected the vacuous failure in:\n" + result.stderr)
})

/**
 * #1505: ten money-document tables are seeded from hand-shaped rows in
 * seed-fixtures.mjs rather than from column types, because a type-derived
 * literal cannot satisfy a format, an amount ceiling or a two-column identity.
 * The fixtures must still be able to fail in the direction they cover, and this
 * pair is that proof on one of them.
 *
 * The baseline holds a customer payment of 500. The pending migration caps the
 * amount at 100 and adds the constraint to a table that already holds rows, so
 * it fails on the populated baseline and succeeds on the empty one - the same
 * tree, the same head, a different answer because one run has rows.
 */
const MONEY_JOURNAL = {
  version: "7",
  dialect: "postgresql",
  entries: [
    { idx: 0, version: "7", when: 1700000000000, tag: "0000_test", breakpoints: true },
    { idx: 1, version: "7", when: 1700000001000, tag: "0001_cap_payment_amount", breakpoints: true },
  ],
}
const MONEY_0000 = `CREATE TABLE "customer_payments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"amount" bigint NOT NULL
);
`
const MONEY_0001 = `ALTER TABLE "customer_payments" ADD CONSTRAINT "ck_customer_payment_amount_max" CHECK ("amount" <= 100);
`
const MONEY_SNAPSHOT = {
  id: "00000000-0000-0000-0000-000000000002",
  prevId: null,
  version: "7",
  dialect: "postgresql",
  tables: {
    "public.customer_payments": {
      checkConstraints: {
        ck_customer_payment_amount_max: {
          name: "ck_customer_payment_amount_max",
          value: '"customer_payments"."amount" <= 100',
        },
      },
      columns: {
        id: { name: "id", type: "uuid", primaryKey: true, notNull: true, default: "gen_random_uuid()" },
        amount: { name: "amount", type: "bigint", primaryKey: false, notNull: true },
      },
      compositePrimaryKeys: {},
      foreignKeys: {},
      indexes: {},
      isRLSEnabled: false,
      name: "customer_payments",
      policies: {},
      schema: "public",
      uniqueConstraints: {},
    },
  },
  enums: {},
  schemas: {},
  sequences: {},
  roles: {},
  policies: {},
  views: {},
  _meta: { columns: {}, schemas: {}, tables: {} },
}
const MONEY_TREE = {
  sql: { "0000_test.sql": MONEY_0000, "0001_cap_payment_amount.sql": MONEY_0001 },
  meta: { "0000_snapshot.json": MONEY_SNAPSHOT, "0001_snapshot.json": MONEY_SNAPSHOT },
  journal: MONEY_JOURNAL,
}

test("--seed-touched: a money-document fixture row fails a migration the empty baseline passes (#1505)", () => {
  const empty = runAuditTree({ ...MONEY_TREE, args: ["--from", "0000"] })
  assert.equal(empty.status, 0, "the empty baseline path should pass:\n" + empty.stdout + empty.stderr)

  const populated = runAuditTree({ ...MONEY_TREE, args: ["--from", "0000", "--seed-touched"] })
  assert.notEqual(
    populated.status,
    0,
    "a constraint the fixture rows violate must fail the populated path, or the fixtures cover nothing:\n" +
      populated.stdout +
      populated.stderr
  )
  assert.ok(
    populated.stdout.includes("seeded customer_payments (fixture: 2 rows)"),
    "expected the hand-shaped rows to be the ones seeded:\n" + populated.stdout
  )
  assert.ok(
    populated.stdout.includes("1 of 1 touched tables hold rows (0 type-derived, 1 hand-shaped)"),
    "expected the summary to credit the fixture, not the type-derived pass:\n" + populated.stdout
  )
})

test("--seed-touched: the same money-document tree passes from scratch, so the rows are the difference", () => {
  const result = runAuditTree(MONEY_TREE)
  assert.equal(result.status, 0, "from scratch on the money fixture should pass:\n" + result.stdout + result.stderr)
})

/**
 * An enum value added by a pending migration names no table: the whole
 * statement is `ALTER TYPE ... ADD VALUE`. The touched set was built from
 * ALTER TABLE / UPDATE / INSERT INTO / CREATE INDEX only, so that shape came
 * out empty and the rehearsal was refused as vacuous - on the one migration
 * that most needs rows underneath it (#1613: 0124 adds CANCELLED to
 * pos_sale_status on a populated pos_sales). The tables come from the
 * catalogue, so any later enum addition is covered without touching the
 * scanner.
 */
const ENUM_JOURNAL = {
  version: "7",
  dialect: "postgresql",
  entries: [
    { idx: 0, version: "7", when: 1700000000000, tag: "0000_status_enum", breakpoints: true },
    { idx: 1, version: "7", when: 1700000001000, tag: "0001_cancelled_status", breakpoints: true },
  ],
}
const ENUM_0000 = `CREATE TYPE "public"."sale_status" AS ENUM('PROCESSING', 'COMPLETED');
--> statement-breakpoint
CREATE TABLE "sales" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"status" "sale_status" DEFAULT 'PROCESSING' NOT NULL
);
`
const ENUM_0001 = `ALTER TYPE "public"."sale_status" ADD VALUE 'CANCELLED';
`
const enumSnapshot = (values) => ({
  id: "00000000-0000-0000-0000-000000000002",
  prevId: null,
  version: "7",
  dialect: "postgresql",
  tables: {
    "public.sales": {
      name: "sales",
      schema: "",
      columns: {
        id: { name: "id", type: "uuid", primaryKey: true, notNull: true, default: "gen_random_uuid()" },
        status: {
          name: "status",
          type: "sale_status",
          typeSchema: "public",
          primaryKey: false,
          notNull: true,
          default: "'PROCESSING'",
        },
      },
      indexes: {},
      foreignKeys: {},
      compositePrimaryKeys: {},
      uniqueConstraints: {},
      checkConstraints: {},
    },
  },
  enums: { "public.sale_status": { name: "sale_status", schema: "public", values } },
})
const ENUM_TREE = {
  sql: { "0000_status_enum.sql": ENUM_0000, "0001_cancelled_status.sql": ENUM_0001 },
  meta: {
    "0000_snapshot.json": enumSnapshot(["PROCESSING", "COMPLETED"]),
    "0001_snapshot.json": enumSnapshot(["PROCESSING", "COMPLETED", "CANCELLED"]),
  },
  journal: ENUM_JOURNAL,
}

test("--seed-touched: an enum-only migration rehearses against the table that uses the enum", () => {
  const result = runAuditTree({ ...ENUM_TREE, args: ["--from", "0000", "--seed-touched"] })
  assert.equal(
    result.status,
    0,
    "an ALTER TYPE ... ADD VALUE migration names no table, so the touched set has to come from " +
      "the catalogue rather than the SQL text; before that it failed as vacuous:\n" +
      result.stdout +
      result.stderr
  )
  assert.ok(
    result.stdout.includes("populated rehearsal: 1 of 1 touched tables hold rows"),
    "expected the enum's table to be the one touched table:\n" + result.stdout
  )
  assert.ok(!result.stdout.includes("vacuous"), "the rehearsal must not be refused as vacuous:\n" + result.stdout)
})
