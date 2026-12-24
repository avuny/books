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
 * - columns: presence, type, nullability, and default values (normalised, see below)
 * - primary keys: the ordered column list
 * - unique constraints: the name and the column set (a name-only drift is
 *   what #1264 was: the 0108 snapshot carried plural constraint names the
 *   SQL never created, and generate would later emit five renames)
 * - foreign keys: local columns, referenced table, referenced columns, ON DELETE and ON UPDATE
 * - indexes that are not backing a primary key or unique constraint: the ordered key
 *   (plain columns and expression text interleaved), uniqueness, access method
 *   (btree/gin) and partial-index predicate
 * - check constraints: the normalised expression
 *
 * What is compared globally:
 *
 * - enums: the name and the ordered values
 *
 * What is deliberately not compared, and why, so the scope is not read as wider than it is:
 *
 * - index sort direction and nulls ordering on index columns, RLS policies, index
 *   storage parameters (`with`) and `concurrently`: build or policy options, not
 *   schema; not in #945
 * - `ARRAY[...]` literals are not rewritten to `'{...}'` by the normaliser: no such
 *   default exists in the tree (the observed array defaults are `'{}'::type[]`,
 *   which cast-stripping covers)
 * - eight CHECK constraints migration 0090 creates that the schema does not
 *   declare (business_applications, business_application_versions,
 *   business_application_modes, business_application_version_modes,
 *   business_application_version_sections): there is nothing on the schema side
 *   to compare them against, so they are skipped by name
 *   (UNDECLARED_MIGRATION_CHECKS) until the schema declares them and the
 *   snapshot is regenerated. The skip stops applying the moment a check of
 *   that name is declared for the table. Follow-up: declare them in
 *   packages/db/src/schema/platform/business-applications.ts, regenerate the
 *   snapshot, remove the skip.
 *
 * The comparisons run on the whole journal, so a change here is proven against
 * the real tree by the schema-drift job going green on the PR: that run is the
 * zero-false-positives proof on `dev` at landing. The mutation tests in
 * audit-schema-drift.test.mjs cover each comparison by changing the SQL of a
 * minimal fixture tree and expecting the audit to fail with the right kind.
 *
 * Run with `pnpm --filter @avuny/db db:audit-schema`. Exits non-zero on any divergence.
 */
import { PGlite } from "@electric-sql/pglite"
import { readFileSync, readdirSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"
import { SEED_FIXTURES, FIXTURE_TABLES } from "./seed-fixtures.mjs"

const here = dirname(fileURLToPath(import.meta.url))
// Overridable for the mutation tests (audit-schema-drift.test.mjs), which point
// the audit at a minimal fixture tree instead of the real one.
const DRIZZLE = process.env.AUDIT_SCHEMA_DRIFT_DRIZZLE || join(here, "..", "drizzle")
const META = process.env.AUDIT_SCHEMA_DRIFT_META || join(DRIZZLE, "meta")

const journal = JSON.parse(readFileSync(join(META, "_journal.json"), "utf8"))
const snapshots = readdirSync(META).filter((f) => f.endsWith("_snapshot.json")).sort()
const snapshot = JSON.parse(readFileSync(join(META, snapshots[snapshots.length - 1]), "utf8"))

/**
 * `--from <idx|tag>`: splits the apply at a journal entry and reports how many
 * statements fall on each side of the split.
 *
 * What this does NOT do, written here so the next reader does not inherit the
 * wrong idea: both phases run into the same empty PGlite, in journal order, so
 * the two slices concatenate to the whole journal and the run is identical to
 * the from-scratch run by construction. It cannot reach a different schema, so
 * it cannot catch a migration that is correct from empty and wrong from a
 * populated older state - the tables the pending migrations alter hold no rows
 * in either run.
 *
 * What it does prove: that the named entry resolves to exactly one journal
 * entry inside this branch's journal, and where the split falls. The
 * schema-drift job uses that as a branch-behind-main check - it reads main's
 * journal tail and fails loudly when this branch does not contain it.
 *
 * The rehearsal that would prove the upgrade is #1497: the pending migrations
 * applied on top of a copy with rows in the tables they touch.
 */
function fail(message) {
  console.error(message)
  process.exit(1)
}

const fromArg = (() => {
  const at = process.argv.indexOf("--from")
  if (at === -1) return null
  const value = process.argv[at + 1]
  if (!value || value.startsWith("--")) fail("--from needs a value: a journal index (e.g. 0120) or a full tag")
  return value
})()

// --seed-touched: after the baseline phase, put one row into every table the
// pending migrations touch, then apply the rest on top. This is the populated
// rehearsal (#1497): a NOT NULL column added with no default, a backfill that
// assumes no nulls, or an UPDATE whose join misses its rows all pass on empty
// tables and fail on a table with rows in it. Requires --from.
const seedTouched = process.argv.includes("--seed-touched")

const baseline = (() => {
  if (seedTouched && fromArg === null) fail("--seed-touched needs --from: there is no baseline to populate")
  if (fromArg === null) return null
  const matches = journal.entries.filter((e) => e.tag === fromArg || String(e.idx).padStart(4, "0") === fromArg)
  if (matches.length !== 1) {
    const tail = journal.entries
      .slice(-5)
      .map((e) => String(e.idx).padStart(4, "0") + " " + e.tag)
      .join("\n  ")
    fail(
      "--from " + JSON.stringify(fromArg) + " matched " + matches.length + " journal entries; it must match exactly one. Recent entries:\n  " + tail
    )
  }
  return matches[0]
})()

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

// Multi-word type names, longest first, for cast-stripping in normalizeExpression.
const TYPE_PHRASES = [
  ["timestamp", "with", "time", "zone"],
  ["timestamp", "without", "time", "zone"],
  ["time", "with", "time", "zone"],
  ["time", "without", "time", "zone"],
  ["double", "precision"],
  ["character", "varying"],
  ["bit", "varying"],
]

/** Canonical JSON text: object keys sorted recursively. */
function canonicalJson(value) {
  if (Array.isArray(value)) return "[" + value.map(canonicalJson).join(",") + "]"
  if (value && typeof value === "object") {
    return "{" + Object.keys(value).sort().map((k) => JSON.stringify(k) + ":" + canonicalJson(value[k])).join(",") + "}"
  }
  return JSON.stringify(value)
}

// Words after which a `(` is a grouping parenthesis, never a function call:
// `AND (a OR b)`, `OR (a AND b)`, `NOT (a)`, `IN (...)`, `LIKE (...)`.
const GROUPING_KEYWORDS = new Set([
  "and", "or", "not", "in", "between", "is", "like", "ilike",
  "exists", "case", "when", "then", "else", "end",
  "any", "all", "some", "array", "check", "select", "distinct", "cast",
])

/**
 * CHECK constraints migration 0090 creates that the schema does not declare:
 * the schema (packages/db/src/schema/platform/business-applications.ts)
 * has no `.check()` on these tables, so the snapshot has nothing to compare
 * the migration checks against. Skipped by name in the extra-check loop
 * until the schema declares them and the snapshot is regenerated; the skip
 * stops applying the moment a check of that name is declared.
 */
const UNDECLARED_MIGRATION_CHECKS = new Set([
  "business_applications:ck_business_applications_status",
  "business_applications:ck_business_applications_key_format",
  "business_application_versions:ck_business_application_versions_status",
  "business_application_versions:ck_ba_versions_number_when_published",
  "business_application_modes:ck_business_application_modes_status",
  "business_application_modes:ck_business_application_modes_key_format",
  "business_application_version_modes:ck_ba_version_modes_layout",
  "business_application_version_sections:ck_ba_version_sections_key_format",
])

/**
 * Postgres deparses LIKE as `~~` and ILIKE as `~~*` (with a leading `!`
 * for the negated forms); the snapshot writes the word form. Collapse the
 * operator spellings to `like` / `ilike` (with a preceding `not`).
 * A single `~` is the regex operator and is left alone.
 */
function collapseLikeOperators(tokens) {
  const out = []
  const isOp = (i, v) => tokens[i] && tokens[i].k === "op" && tokens[i].v === v
  for (let t = 0; t < tokens.length; t++) {
    const tok = tokens[t]
    if (tok.k === "op" && tok.v === "!" && isOp(t + 1, "~") && isOp(t + 2, "~") && isOp(t + 3, "*")) {
      out.push({ k: "word", v: "not" }, { k: "word", v: "ilike" })
      t += 3
    } else if (tok.k === "op" && tok.v === "~" && isOp(t + 1, "~") && isOp(t + 2, "*")) {
      out.push({ k: "word", v: "ilike" })
      t += 2
    } else if (tok.k === "op" && tok.v === "!" && isOp(t + 1, "~") && isOp(t + 2, "~")) {
      out.push({ k: "word", v: "not" }, { k: "word", v: "like" })
      t += 2
    } else if (tok.k === "op" && tok.v === "~" && isOp(t + 1, "~")) {
      out.push({ k: "word", v: "like" })
      t += 1
    } else {
      out.push(tok)
    }
  }
  return out
}

// Words that end the operand before a BETWEEN (the operand is the expression
// back to the last one of these, a comma, a comparison or an open paren).
// `not` is a boundary too: `NOT x BETWEEN ...` keeps its NOT outside the
// operand, and `x NOT BETWEEN ...` is caught before the scan.
const BETWEEN_BOUNDARY_WORDS = new Set(["and", "or", "not", "is", "in", "like", "ilike", "between"])
const COMPARISON_OPS = new Set(["=", "<>", "!=", "<", ">", "<=", ">="])

/**
 * One pass of the structural rewrites: `x BETWEEN a AND b` to
 * `(x >= a AND x <= b)`, `x NOT BETWEEN a AND b` to `(x < a OR x > b)`,
 * `NOT x BETWEEN a AND b` to `NOT (x >= a AND x <= b)`, and
 * `x = ANY (ARRAY[...])` to `x IN (...)`, and a one-element IN list
 * `x IN (a)` to `x = a` (Postgres deparses a single-element IN as a plain
 * equality). The BETWEEN expansion is parenthesised so the parenthesis rule
 * keeps or drops it exactly as it does Postgres' own parenthesised deparse.
 * Note: `>=` and `<=` are emitted as two one-character op tokens (`>` + `=`,
 * `<` + `=`), because the tokenizer splits multi-character operators that
 * way; a single `>=` token would join as `>=` while the deparsed side joins
 * as `> =`. Returns the same array when nothing changed, so the caller can
 * loop to a fixpoint for nesting.
 */
/**
 * Whether the `in` at index `i` is the separator of a POSITION(...) call
 * (`POSITION(x IN y)`), not an IN list. The separator sits one level inside
 * the POSITION parens; find that enclosing paren and look at the word
 * before it. Without this, the one-element IN rewrite would turn the
 * deparsed `POSITION(('--') IN (code))` into `POSITION(('--') = code)`,
 * mangling a call the snapshot writes as `position('--' in code)`.
 */
function isPositionSeparator(tokens, i) {
  let depth = 0
  for (let j = i - 1; j >= 0; j--) {
    const t = tokens[j]
    if (t.k === "op" && t.v === ")") depth++
    else if (t.k === "op" && t.v === "(") {
      if (depth === 0) {
        return tokens[j - 1] && tokens[j - 1].k === "word" && tokens[j - 1].v === "position"
      }
      depth--
    }
  }
  return false
}

function rewriteExpressionsOnce(tokens) {
  for (let i = 0; i < tokens.length; i++) {
    if (tokens[i].k !== "word" || tokens[i].v !== "between") continue
    // `x NOT BETWEEN a AND b`: the NOT sits just before BETWEEN.
    let end = i
    let notBetween = false
    if (tokens[i - 1] && tokens[i - 1].k === "word" && tokens[i - 1].v === "not") {
      notBetween = true
      end = i - 1
    }
    // The operand is the tail back to the last boundary.
    let start = end
    let depth = 0
    while (start > 0) {
      const t = tokens[start - 1]
      if (t.k === "op" && t.v === ")") depth++
      else if (t.k === "op" && t.v === "(") {
        if (depth === 0) break
        depth--
      } else if (depth === 0 && (
        (t.k === "op" && (t.v === "," || COMPARISON_OPS.has(t.v))) ||
        (t.k === "word" && BETWEEN_BOUNDARY_WORDS.has(t.v))
      )) break
      start--
    }
    if (start === end) continue // no operand: leave the BETWEEN alone
    const operand = tokens.slice(start, end)
    // `NOT x BETWEEN a AND b`: the NOT sits just before the operand.
    const notBeforeOperand =
      tokens[start - 1] && tokens[start - 1].k === "word" && tokens[start - 1].v === "not"
    // Lower bound: up to the first AND at depth 0.
    let j = i + 1
    depth = 0
    while (j < tokens.length) {
      const t = tokens[j]
      if (t.k === "op" && t.v === "(") depth++
      else if (t.k === "op" && t.v === ")") {
        if (depth === 0) break
        depth--
      } else if (depth === 0 && t.k === "word" && t.v === "and") break
      j++
    }
    if (j >= tokens.length) continue // no AND: not a BETWEEN
    const lo = tokens.slice(i + 1, j)
    // Upper bound: up to the next AND/OR/close-paren/comma at depth 0.
    let k = j + 1
    depth = 0
    while (k < tokens.length) {
      const t = tokens[k]
      if (t.k === "op" && t.v === "(") depth++
      else if (t.k === "op" && t.v === ")") {
        if (depth === 0) break
        depth--
      } else if (depth === 0 && ((t.k === "op" && t.v === ",") ||
        (t.k === "word" && (t.v === "and" || t.v === "or")))) break
      k++
    }
    const hi = tokens.slice(j + 1, k)
    if (lo.length === 0 || hi.length === 0) continue
    const op = (v) => ({ k: "op", v })
    const word = (v) => ({ k: "word", v })
    if (notBetween) {
      return [
        ...tokens.slice(0, start),
        op("("), ...operand, op("<"), ...lo, word("or"), ...operand, op(">"), ...hi, op(")"),
        ...tokens.slice(k),
      ]
    }
    if (notBeforeOperand) {
      return [
        ...tokens.slice(0, start - 1),
        word("not"), op("("), ...operand, op(">"), op("="), ...lo, word("and"), ...operand, op("<"), op("="), ...hi, op(")"),
        ...tokens.slice(k),
      ]
    }
    return [
      ...tokens.slice(0, start),
      op("("), ...operand, op(">"), op("="), ...lo, word("and"), ...operand, op("<"), op("="), ...hi, op(")"),
      ...tokens.slice(k),
    ]
  }
  // `x = ANY (ARRAY[...])` to `x IN (...)`.
  for (let i = 0; i < tokens.length; i++) {
    if (tokens[i].k !== "op" || tokens[i].v !== "=") continue
    const any = tokens[i + 1]
    const open = tokens[i + 2]
    const array = tokens[i + 3]
    const bracket = tokens[i + 4]
    if (!any || any.k !== "word" || any.v !== "any") continue
    if (!open || open.k !== "op" || open.v !== "(") continue
    if (!array || array.k !== "word" || array.v !== "array") continue
    if (!bracket || bracket.k !== "op" || bracket.v !== "[") continue
    let depth = 0
    let j = i + 5
    while (j < tokens.length) {
      const t = tokens[j]
      if (t.k === "op" && t.v === "[") depth++
      else if (t.k === "op" && t.v === "]") {
        if (depth === 0) break
        depth--
      }
      j++
    }
    if (j >= tokens.length) continue
    if (!tokens[j + 1] || tokens[j + 1].k !== "op" || tokens[j + 1].v !== ")") continue
    return [
      ...tokens.slice(0, i),
      { k: "word", v: "in" }, { k: "op", v: "(" }, ...tokens.slice(i + 5, j), { k: "op", v: ")" },
      ...tokens.slice(j + 2),
    ]
  }
  // `x IN (a)` to `x = a`: Postgres deparses a single-element IN list as a
  // plain equality, so the one-element list and the equality are the same
  // check. A multi-element list is left alone. `x NOT IN (a)` is left alone
  // too: the operand scan stops at the NOT, so there is no operand to
  // rewrite with. The `in` of a POSITION(x IN y) call is left alone too
  // (isPositionSeparator): it is that function's separator, not an IN list.
  for (let i = 0; i < tokens.length; i++) {
    if (tokens[i].k !== "word" || tokens[i].v !== "in") continue
    const open = tokens[i + 1]
    if (!open || open.k !== "op" || open.v !== "(") continue
    // The `in` of a POSITION(x IN y) call is that function's separator, not
    // an IN list: leave it alone.
    if (isPositionSeparator(tokens, i)) continue
    let depth = 0
    let j = i + 2
    let single = true
    let close = -1
    while (j < tokens.length) {
      const t = tokens[j]
      if (t.k === "op" && t.v === "(") depth++
      else if (t.k === "op" && t.v === ")") {
        if (depth === 0) { close = j; break }
        depth--
      } else if (depth === 0 && t.k === "op" && t.v === ",") {
        single = false
      }
      j++
    }
    if (close === -1 || !single) continue
    // The operand is the tail back to the last boundary (same rule as BETWEEN).
    let start = i
    depth = 0
    while (start > 0) {
      const t = tokens[start - 1]
      if (t.k === "op" && t.v === ")") depth++
      else if (t.k === "op" && t.v === "(") {
        if (depth === 0) break
        depth--
      } else if (depth === 0 && (
        (t.k === "op" && (t.v === "," || COMPARISON_OPS.has(t.v))) ||
        (t.k === "word" && BETWEEN_BOUNDARY_WORDS.has(t.v))
      )) break
      start--
    }
    if (start === i) continue // no operand: leave the IN alone
    const operand = tokens.slice(start, i)
    const elem = tokens.slice(i + 2, close)
    if (elem.length === 0) continue
    return [
      ...tokens.slice(0, start),
      ...operand, { k: "op", v: "=" }, ...elem,
      ...tokens.slice(close + 1),
    ]
  }
  return tokens
}

function rewriteExpressions(tokens) {
  let current = tokens
  for (let n = 0; n < 50; n++) {
    const next = rewriteExpressionsOnce(current)
    if (next === current) return current
    current = next
  }
  return current
}

/**
 * Compare expressions across the two spellings of the same value: the Drizzle
 * snapshot and Postgres' own deparse (pg_get_expr / pg_get_constraintdef).
 *
 * The spellings differ systematically, never in meaning, so both sides are
 * normalised to one form:
 * - case is folded outside string literals (Postgres deparses `FALSE` as
 *   `false`, the snapshot writes `False`; partial predicates differ the same way);
 * - casts are dropped (`'DRAFT'::public.journal_entry_status` is the same
 *   default as `'DRAFT'`; the column type is compared separately);
 * - table qualifiers are dropped (`"roles"."name"` and `name` are the same
 *   column here: every compared expression belongs to one table);
 * - a quoted number is the same default as the bare number (`'0'` and `0`);
 *   a negative one keeps its minus as a separate operator (`'-1'` and `-1`:
 *   the bare form tokenises the minus on its own);
 * - `CURRENT_TIMESTAMP` is `now()`;
 * - grouping parentheses are dropped where they do not change AND/OR grouping,
 *   and only function-call parentheses are kept (the snapshot and Postgres
 *   parenthesise the same expression differently: `((a AND b))` against
 *   `a AND b`; a parenthesis that wraps an OR inside an AND, or an AND inside
 *   an OR, is kept because dropping it would change the meaning);
 * - `x BETWEEN a AND b` is `x >= a AND x <= b` (`x NOT BETWEEN a AND b` is
 *   `x < a OR x > b`): Postgres deparses BETWEEN into the expanded form, so
 *   the snapshot spelling is rewritten to it, parenthesised so the AND/OR
 *   grouping survives the parenthesis rule;
 * - `x IN (...)` is `x = ANY (ARRAY[...])`: Postgres deparses an IN list
 *   against a typed column into the ANY form; a one-element list is a plain
 *   equality instead (`x IN (a)` is `x = a`), which is what Postgres
 *   deparses a single-element IN to. The `in` of a POSITION(x IN y) call
 *   is that function's separator, not an IN list, and is left alone;
 * - `LIKE` is Postgres' `~~` (`ILIKE` is `~~*`, with a leading `!` for the
 *   negated forms): the operator spelling is collapsed to the word form;
 * - a string literal that is a JSON document compares by value, not by
 *   spacing (`'{"mode":"NONE"}'` and `'{"mode": "NONE"}'` are the same jsonb
 *   default); object keys are sorted, so key order does not matter either.
 *   Other string literals are never touched: their case and contents are the
 *   value.
 * - the `CHECK (...)` wrapper from pg_get_constraintdef is dropped.
 *
 * What it deliberately does not do is rewrite `ARRAY[...]` literals (see the
 * header); the observed array defaults are `'{}'::type[]`, which
 * cast-stripping covers.
 */
function normalizeExpression(value) {
  if (value === undefined || value === null) return ""
  const input = String(value)
  const tokens = []
  let i = 0
  while (i < input.length) {
    const ch = input[i]
    if (ch === "'") {
      let j = i + 1
      while (j < input.length) {
        if (input[j] === "'") {
          if (input[j + 1] === "'") { j += 2; continue }
          break
        }
        j++
      }
      const end = j < input.length ? j + 1 : input.length
      tokens.push({ k: "str", v: input.slice(i, end) })
      i = end
    } else if (ch === '"') {
      const j = input.indexOf('"', i + 1)
      const end = j === -1 ? input.length - 1 : j
      const inner = input.slice(i + 1, end).toLowerCase()
      tokens.push({ k: "id", v: /^[a-z_][a-z0-9_]*$/.test(inner) ? inner : '"' + inner + '"' })
      i = end + 1
    } else if (/[A-Za-z_]/.test(ch)) {
      let j = i + 1
      while (j < input.length && /[A-Za-z0-9_]/.test(input[j])) j++
      tokens.push({ k: "word", v: input.slice(i, j).toLowerCase() })
      i = j
    } else if (/[0-9]/.test(ch)) {
      let j = i + 1
      while (j < input.length && /[0-9]/.test(input[j])) j++
      if (input[j] === "." && /[0-9]/.test(input[j + 1] || "")) {
        j++
        while (j < input.length && /[0-9]/.test(input[j])) j++
      }
      tokens.push({ k: "num", v: input.slice(i, j) })
      i = j
    } else if (/\s/.test(ch)) {
      i++
    } else if (input.startsWith("::", i)) {
      tokens.push({ k: "cast", v: "::" })
      i += 2
    } else {
      tokens.push({ k: "op", v: ch })
      i++
    }
  }

  // pg_get_constraintdef wraps the expression in CHECK (...); drop the word,
  // the paren rule below drops its parentheses.
  if (tokens[0] && tokens[0].k === "word" && tokens[0].v === "check") tokens.shift()

  const out = []
  for (let t = 0; t < tokens.length; t++) {
    const tok = tokens[t]
    // CURRENT_TIMESTAMP is now().
    if (tok.k === "word" && tok.v === "current_timestamp") {
      out.push({ k: "word", v: "now" }, { k: "op", v: "(" }, { k: "op", v: ")" })
      continue
    }
    // A quoted number is the same default as the bare number ('0' and 0).
    // A negative one is emitted as a minus operator plus the digits, because
    // the tokenizer splits a bare -1 that way: `'-1'` must become `-` `1`,
    // not a single `-1` token, or it will not meet the bare form
    // (catalog_limits_default_chk).
    if (tok.k === "str" && /^'-?\d+(\.\d+)?'$/.test(tok.v)) {
      const digits = tok.v.slice(1, -1)
      if (digits.startsWith("-")) {
        out.push({ k: "op", v: "-" }, { k: "num", v: digits.slice(1) })
      } else {
        out.push({ k: "num", v: digits })
      }
      continue
    }
    // A string literal that is a JSON document compares by value, not by
    // spacing: `'{"mode":"NONE"}'` and `'{"mode": "NONE"}'` are the same
    // jsonb default (hr_leave_types.carry_over_rule). Only objects and
    // arrays are rewritten; any other literal is left alone.
    if (tok.k === "str") {
      const raw = tok.v.slice(1, -1).replace(/''/g, "'")
      let parsed
      try {
        parsed = JSON.parse(raw)
      } catch {
        parsed = undefined
      }
      if (parsed && typeof parsed === "object") {
        out.push({ k: "str", v: "'" + canonicalJson(parsed).replace(/'/g, "''") + "'" })
        continue
      }
    }
    // Casts are dropped: the column type is compared separately.
    if (tok.k === "cast") {
      let j = t + 1
      let consumedName = false
      // Optional schema qualifier: public.type
      if (tokens[j] && (tokens[j].k === "word" || tokens[j].k === "id") &&
          tokens[j + 1] && tokens[j + 1].k === "op" && tokens[j + 1].v === "." &&
          tokens[j + 2] && (tokens[j + 2].k === "word" || tokens[j + 2].k === "id")) {
        j += 3
        consumedName = true
      }
      // Multi-word type name, longest first.
      for (const phrase of TYPE_PHRASES) {
        if (phrase.every((w, k) => tokens[j + k] && tokens[j + k].k === "word" && tokens[j + k].v === w)) {
          j += phrase.length
          consumedName = true
          break
        }
      }
      // Single-word type name.
      if (!consumedName && tokens[j] && tokens[j].k === "word") {
        j++
        consumedName = true
      }
      // Optional (args), e.g. numeric(18, 6) or character varying(10).
      if (tokens[j] && tokens[j].k === "op" && tokens[j].v === "(") {
        let depth = 0
        while (j < tokens.length) {
          if (tokens[j].k === "op" && tokens[j].v === "(") depth++
          if (tokens[j].k === "op" && tokens[j].v === ")") {
            depth--
            j++
            if (depth === 0) break
            continue
          }
          j++
        }
      }
      // Optional with/without time zone (timestamp(3) with time zone).
      if (tokens[j] && tokens[j].k === "word" && (tokens[j].v === "with" || tokens[j].v === "without") &&
          tokens[j + 1] && tokens[j + 1].k === "word" && tokens[j + 1].v === "time" &&
          tokens[j + 2] && tokens[j + 2].k === "word" && tokens[j + 2].v === "zone") {
        j += 3
      }
      // Optional [] suffixes, e.g. text[].
      while (tokens[j] && tokens[j].k === "op" && tokens[j].v === "[" &&
             tokens[j + 1] && tokens[j + 1].k === "op" && tokens[j + 1].v === "]") {
        j += 2
      }
      t = j - 1
      continue
    }
    out.push(tok)
  }

  // Postgres deparses LIKE as `~~`; collapse the operator to the word form.
  const collapsed = collapseLikeOperators(out)

  // Table qualifiers are dropped: every compared expression belongs to one table.
  const qualified = []
  for (let t = 0; t < collapsed.length; t++) {
    const tok = collapsed[t]
    if ((tok.k === "word" || tok.k === "id") &&
        collapsed[t + 1] && collapsed[t + 1].k === "op" && collapsed[t + 1].v === "." &&
        collapsed[t + 2] && (collapsed[t + 2].k === "word" || collapsed[t + 2].k === "id")) {
      t++
      continue
    }
    qualified.push(tok)
  }

  // BETWEEN / IN-list spellings are rewritten to Postgres' expanded form.
  const rewritten = rewriteExpressions(qualified)

  // Grouping parentheses are dropped where they do not change AND/OR grouping;
  // only function-call parentheses are kept, plus parentheses that wrap an OR
  // inside an AND (or an AND inside an OR), where dropping would change the
  // meaning. Postgres wraps every AND/OR operand in parentheses; the snapshot
  // does not, so the redundant wrappers have to go for the two sides to meet.
  const match = new Map()
  {
    const opens = []
    for (let i = 0; i < rewritten.length; i++) {
      if (rewritten[i].k === "op" && rewritten[i].v === "(") opens.push(i)
      else if (rewritten[i].k === "op" && rewritten[i].v === ")") {
        const open = opens.pop()
        if (open !== undefined) {
          match.set(open, i)
          match.set(i, open)
        }
      }
    }
  }
  // Whether the group (open, close) contains a top-level word `word`.
  const groupHas = (open, close, word) => {
    let depth = 0
    for (let i = open + 1; i < close; i++) {
      const t = rewritten[i]
      if (t.k === "op" && t.v === "(") depth++
      else if (t.k === "op" && t.v === ")") depth--
      else if (depth === 0 && t.k === "word" && t.v === word) return true
    }
    return false
  }
  const kept = []
  const stack = []
  for (let idx = 0; idx < rewritten.length; idx++) {
    const tok = rewritten[idx]
    if (tok.k === "op" && tok.v === "(") {
      const prev = kept[kept.length - 1]
      let isCall = false
      if (prev && (prev.k === "word" || prev.k === "id")) {
        if (prev.k === "word" && GROUPING_KEYWORDS.has(prev.v)) {
          const close = match.get(idx)
          if (prev.v === "in" || prev.v === "like" || prev.v === "ilike" || prev.v === "between") {
            isCall = false
          } else if (close === undefined) {
            isCall = true
          } else if (prev.v === "and") {
            isCall = groupHas(idx, close, "or")
          } else if (prev.v === "or") {
            isCall = groupHas(idx, close, "and")
          } else if (prev.v === "not") {
            isCall = groupHas(idx, close, "and") || groupHas(idx, close, "or")
          } else {
            isCall = true
          }
        } else {
          isCall = true
        }
      }
      stack.push(isCall)
      if (isCall) kept.push(tok)
    } else if (tok.k === "op" && tok.v === ")") {
      if (stack.pop()) kept.push(tok)
    } else {
      kept.push(tok)
    }
  }

  return kept.map((tok) => tok.v).join(" ").trim()
}

/** Split a comma-separated expression list on top-level commas only. */
function splitTopLevel(value) {
  const parts = []
  let depth = 0
  let inStr = false
  let cur = ""
  for (let i = 0; i < value.length; i++) {
    const ch = value[i]
    if (inStr) {
      cur += ch
      if (ch === "'") {
        if (value[i + 1] === "'") { cur += value[i + 1]; i++ }
        else inStr = false
      }
    } else if (ch === "'") {
      inStr = true
      cur += ch
    } else if (ch === '"') {
      const j = value.indexOf('"', i + 1)
      const end = j === -1 ? value.length : j + 1
      cur += value.slice(i, end)
      i = end - 1
    } else if (ch === "(") {
      depth++
      cur += ch
    } else if (ch === ")") {
      depth--
      cur += ch
    } else if (ch === "," && depth === 0) {
      parts.push(cur)
      cur = ""
    } else {
      cur += ch
    }
  }
  if (cur.trim() !== "") parts.push(cur)
  return parts
}

const db = new PGlite()
let applied = 0
let appliedBaseline = 0
const baselineEnd = baseline === null ? 0 : journal.entries.findIndex((e) => e.idx === baseline.idx) + 1
const phases =
  baseline === null
    ? [journal.entries, []]
    : [journal.entries.slice(0, baselineEnd), journal.entries.slice(baselineEnd)]

const sqlFor = (entry) => readFileSync(join(DRIZZLE, entry.tag + ".sql"), "utf8")
async function applyEntries(entries, counter) {
  for (const entry of entries) {
    for (const chunk of sqlFor(entry).split("--> statement-breakpoint")) {
      const statement = chunk.trim()
      if (!statement) continue
      await db.exec(statement + ";")
      applied++
      counter()
    }
  }
}

await applyEntries(phases[0], () => {
  appliedBaseline++
})

/**
 * The populated rehearsal (#1497). One row per table that a pending migration
 * mentions, inserted after the baseline and before the rest is applied, so a
 * NOT NULL column added with no default, a backfill that assumes no nulls or an
 * UPDATE whose join misses its rows has rows to fail on. On an empty table all
 * three pass, which is why the from-scratch run cannot see them.
 *
 * FK triggers are relaxed while seeding, because a generic one-row-per-table
 * insert has no dependency order and would otherwise be blocked by a parent row
 * it has not inserted yet. That means this rehearses column-level and
 * row-count-dependent migration behaviour, not foreign-key correctness.
 *
 * A table whose required columns include a type with no literal below is
 * skipped and named in the output rather than silently left empty. Tables in
 * FIXTURE_TABLES are left to seed-fixtures.mjs instead: a value built from a
 * column's type cannot satisfy a format, an amount ceiling or a two-column
 * identity, and those tables need hand-shaped rows (#1505).
 */
async function seedTouchedTables(pendingSql, present) {
  const touched = new Set()
  // The UPDATE alternative must not match the `ON UPDATE no action` clause
  // of a foreign key (#1307's 0131): that added a pseudo-table `no` to the
  // touched set and defeated the new-table-only skip below.
  const re =
    /(?:ALTER TABLE|INSERT INTO|(?<!\bON\s+)UPDATE)\s+(?:IF NOT EXISTS\s+)?(?:"?public"?\.)?"?([a-z0-9_]+)"?|CREATE\s+(?:UNIQUE\s+)?INDEX[^;]*?\sON\s+(?:"?public"?\.)?"?([a-z0-9_]+)"?/gi
  for (const sql of pendingSql) {
    for (const m of sql.matchAll(re)) touched.add(m[1] || m[2])
  }
  // An enum value added by a pending migration touches every table that has a
  // column of that type, and it names none of them: `ALTER TYPE ... ADD VALUE`
  // is the whole statement. Without this the touched set is empty for that
  // shape and the rehearsal is refused as vacuous on the one migration that
  // most needs rows underneath it (#1613, 0124 adds CANCELLED to
  // pos_sale_status). The tables are read from the catalogue rather than
  // guessed, so a later enum addition is covered without touching this code.
  for (const sql of pendingSql) {
    for (const m of sql.matchAll(
      /ALTER\s+TYPE\s+(?:"?public"?\.)?"?([a-z0-9_]+)"?\s+ADD\s+VALUE/gi
    )) {
      const rows = await db.query(
        "select c.relname as tbl from pg_attribute a join pg_class c on c.oid = a.attrelid join pg_type t on t.oid = a.atttypid where t.typname = $1 and c.relkind = 'r' and a.attnum > 0 and not a.attisdropped",
        [m[1]]
      )
      for (const row of rows.rows) touched.add(row.tbl)
    }
  }
  const targets = [...touched].filter((t) => present.has(t)).sort()
  if (targets.length === 0) {
    // A pending set that only creates new tables has nothing to populate:
    // those tables hold no baseline rows, so the from-scratch run is the
    // proof of their creation and a populated rehearsal would repeat it.
    // #1307 is that shape by design (0131 creates operational_branches and
    // touches no baseline table), and failing it as vacuous made a correct
    // migration unmergeable. This is a skip with a stated reason, not a
    // weakening: it applies only when every table the pending SQL mentions
    // is one it creates, none of them exists at the baseline, and nothing
    // drops, deletes from or truncates a baseline table (shapes the
    // touched set above does not capture). Anything else still fails.
    const created = new Set()
    for (const sql of pendingSql) {
      for (const m of sql.matchAll(
        /CREATE\s+TABLE\s+(?:IF\s+NOT\s+EXISTS\s+)?(?:"?public"?\.)?"?([a-z0-9_]+)"?/gi
      )) {
        created.add(m[1])
      }
    }
    const destructive = new Set()
    for (const sql of pendingSql) {
      for (const m of sql.matchAll(
        /(?:DROP\s+TABLE|DELETE\s+FROM|TRUNCATE(?:\s+TABLE)?)\s+(?:IF\s+EXISTS\s+)?(?:"?public"?\.)?"?([a-z0-9_]+)"?/gi
      )) {
        destructive.add(m[1])
      }
    }
    const newTableOnly =
      created.size > 0 &&
      [...created].every((t) => !present.has(t)) &&
      [...touched].every((t) => created.has(t)) &&
      ![...destructive].some((t) => present.has(t))
    if (newTableOnly) {
      return { targets, seeded: [], skipped: [], newTables: [...created].sort() }
    }
    fail(
      "--seed-touched found no table that both exists at the baseline and is mentioned by a pending migration; the rehearsal would be vacuous"
    )
  }

  const enums = new Map()
  const enumRows = await db.query(
    "select t.typname as typ, e.enumlabel as label from pg_type t join pg_enum e on e.enumtypid = t.oid order by t.typname, e.enumsortorder"
  )
  for (const r of enumRows.rows) {
    if (!enums.has(r.typ)) enums.set(r.typ, r.label)
  }

  const required = new Map()
  const requiredRows = await db.query(
    "select c.table_name as tbl, c.column_name as col, c.udt_name as udt, t.typtype as typtype " +
      "from information_schema.columns c join pg_type t on t.typname = c.udt_name " +
      "where c.table_schema = 'public' and c.is_nullable = 'NO' and c.column_default is null"
  )
  for (const r of requiredRows.rows) {
    if (!required.has(r.tbl)) required.set(r.tbl, [])
    required.get(r.tbl).push(r)
  }

  const literal = (col) => {
    if (col.typtype === "e") return enums.has(col.udt) ? "'" + enums.get(col.udt) + "'" : null
    if (col.udt === "uuid") return "gen_random_uuid()"
    if (["text", "varchar", "bpchar", "citext", "name"].includes(col.udt)) return "'x'"
    if (["int2", "int4", "int8", "numeric", "float4", "float8", "money"].includes(col.udt)) return "1"
    if (col.udt === "bool") return "false"
    if (["timestamptz", "timestamp", "date", "time"].includes(col.udt)) return "now()"
    if (["jsonb", "json"].includes(col.udt)) return "'{}'"
    if (col.udt === "interval") return "'0 seconds'"
    if (col.udt.startsWith("_")) return "'{}'"
    return null
  }

  let relaxed = false
  try {
    await db.exec("SET session_replication_role = replica;")
    relaxed = true
  } catch {
    // Not fatal: tables blocked by a missing parent row are reported below.
  }

  const seeded = []
  const skipped = []
  for (const table of targets) {
    if (FIXTURE_TABLES.has(table)) continue
    const cols = required.get(table) || []
    const values = []
    let unsupported = null
    for (const col of cols) {
      const lit = literal(col)
      if (lit === null) {
        unsupported = col.col + " (" + col.udt + ")"
        break
      }
      values.push({ col: col.col, lit })
    }
    if (unsupported !== null) {
      skipped.push(table + ": no literal for " + unsupported)
      continue
    }
    const insert =
      values.length === 0
        ? 'INSERT INTO "' + table + '" DEFAULT VALUES;'
        : 'INSERT INTO "' +
          table +
          '" (' +
          values.map((v) => '"' + v.col + '"').join(", ") +
          ") VALUES (" +
          values.map((v) => v.lit).join(", ") +
          ");"
    try {
      await db.exec(insert)
      seeded.push(table)
    } catch (error) {
      skipped.push(table + ": " + String(error.message || error).split("\n")[0])
    }
  }
  if (relaxed) {
    try {
      await db.exec("SET session_replication_role = origin;")
    } catch {
      // The session ends with the process; nothing to restore before the comparison.
    }
  }
  return { targets, seeded, skipped, newTables: [] }
}

/**
 * The hand-shaped half of the populated rehearsal (#1505). seed-fixtures.mjs
 * carries the rows; this applies them in the order it declares, which is the
 * dependency order, and narrows each row to the columns the baseline table
 * actually has so the same fixtures can run against a minimal test tree.
 *
 * A fixture that cannot be inserted is a bug in the fixture, not a limit of a
 * type-derived literal, so it fails the run instead of being reported as a skip.
 */
async function seedFixtures(present) {
  const applied = new Map()
  for (const fixture of SEED_FIXTURES) {
    if (!present.has(fixture.table)) continue
    const cols = await db.query(
      "select column_name, is_nullable, column_default from information_schema.columns where table_schema = 'public' and table_name = $1",
      [fixture.table]
    )
    const known = new Set(cols.rows.map((r) => r.column_name))
    const unfilled = cols.rows
      .filter((r) => r.is_nullable === "NO" && r.column_default === null)
      .map((r) => r.column_name)
      .filter((c) => !fixture.rows.every((row) => Object.prototype.hasOwnProperty.call(row, c)))
    if (unfilled.length > 0) {
      fail(
        "fixture for " + fixture.table + " does not fill " + unfilled.join(", ") + ": the baseline has no default for it"
      )
    }
    for (const row of fixture.rows) {
      const keys = Object.keys(row).filter((k) => known.has(k))
      const insert =
        'INSERT INTO "' +
        fixture.table +
        '" (' +
        keys.map((k) => '"' + k + '"').join(", ") +
        ") VALUES (" +
        keys.map((k) => row[k]).join(", ") +
        ");"
      try {
        await db.exec(insert)
      } catch (error) {
        fail("fixture row for " + fixture.table + " did not insert: " + String(error.message || error).split("\n")[0])
      }
    }
    applied.set(fixture.table, fixture.rows.length)
  }
  return applied
}

if (seedTouched && phases[1].length === 0) {
  // A branch that carries no migration has nothing to rehearse: the populated
  // run would repeat the from-scratch run with extra steps. That is the normal
  // case for a code-only PR once main carries the newest journal entry, and
  // failing on an empty set made every such PR red. The vacuous failure inside
  // seedTouchedTables still covers what it was written for: pending migrations
  // that touch no table present at the baseline.
  console.log("no pending migrations after " + baseline.tag + ": nothing to rehearse, so the populated run is skipped")
}

if (seedTouched && phases[1].length > 0) {
  const present = new Set(
    (await db.query("select tablename from pg_tables where schemaname = 'public'")).rows.map((r) => r.tablename)
  )
  const pendingSql = phases[1].map(sqlFor)
  const { targets, seeded, skipped, newTables } = await seedTouchedTables(pendingSql, present)
  const fixtures = newTables.length > 0 ? new Map() : await seedFixtures(present)
  const fixtureTargets = targets.filter((t) => fixtures.has(t))
  const withRows = new Set([...seeded, ...fixtureTargets])
  const stillSkipped = skipped.filter((line) => !withRows.has(line.split(":")[0]))
  if (newTables.length > 0) {
    console.log(
      "populated rehearsal skipped: pending migrations only create new table(s) " +
        newTables.join(", ") +
        ", which hold no baseline rows to rehearse against; the from-scratch run covers their creation"
    )
  }
  console.log(
    "populated rehearsal: " +
      withRows.size +
      " of " +
      targets.length +
      " touched tables hold rows (" +
      seeded.length +
      " type-derived, " +
      fixtureTargets.length +
      " hand-shaped)" +
      (stillSkipped.length === 0 ? ", none skipped" : ", skipped " + stillSkipped.length)
  )
  for (const table of targets) {
    if (fixtures.has(table)) {
      const n = fixtures.get(table)
      console.log("  seeded " + table + " (fixture: " + n + (n === 1 ? " row)" : " rows)"))
    }
    else if (seeded.includes(table)) console.log("  seeded " + table)
  }
  for (const line of stillSkipped) console.log("  skipped " + line)
  if (withRows.size === 0 && newTables.length === 0) {
    fail("--seed-touched seeded nothing: every touched table was skipped, so the rehearsal proves nothing")
  }
}

await applyEntries(phases[1], () => {})

if (baseline !== null && phases[1].length === 0) {
  console.log("no pending migrations after " + baseline.tag + ": this run is the from-scratch run")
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
         am.amname as method, pg_get_expr(ix.indpred, ix.indrelid) as pred,
         pg_get_expr(ix.indexprs, ix.indrelid) as exprs,
         (select array_agg(a.attname order by k.ord) from unnest(ix.indkey::int2[]) with ordinality k(attnum, ord)
            join pg_attribute a on a.attrelid = c.oid and a.attnum = k.attnum) as cols
  from pg_index ix
  join pg_class i on i.oid = ix.indexrelid
  join pg_class c on c.oid = ix.indrelid
  join pg_am am on am.oid = i.relam
  join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public' and c.relkind = 'r'`)).rows
const checks = (await db.query(`
  select c.relname as tbl, con.conname as name, pg_get_constraintdef(con.oid) as def
  from pg_constraint con
  join pg_class c on c.oid = con.conrelid
  join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public' and con.contype = 'c'`)).rows
const enums = (await db.query(`
  select t.typname as name,
         (select array_agg(e.enumlabel order by e.enumsortorder) from pg_enum e where e.enumtypid = t.oid) as vals
  from pg_type t
  join pg_namespace n on n.oid = t.typnamespace
  where n.nspname = 'public' and t.typtype = 'e'`)).rows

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
  ;(dbIndexes[row.tbl] ||= []).push(row)
}
const dbChecks = {}
for (const row of checks) (dbChecks[row.tbl] ||= []).push(row)
const dbEnums = {}
for (const row of enums) dbEnums[row.name] = row.vals || []

const sortedColumns = (list) => (list || []).slice().sort().join(",")

/**
 * The ordered key of an index as the snapshot declares it: plain columns by
 * name, expression columns by their normalised expression text.
 */
const snapshotIndexKey = (index) =>
  (index.columns || []).map((c) => {
    if (typeof c === "string") return c.toLowerCase()
    if (c.isExpression) return normalizeExpression(c.expression)
    return String(c.expression ?? "").toLowerCase()
  })

/**
 * The ordered key of an index as the database has it: plain columns from
 * indkey, expression columns from indexprs interleaved in key order.
 */
const dbIndexKey = (row) => {
  const exprs = row.exprs ? splitTopLevel(row.exprs) : []
  let plain = 0
  let expr = 0
  return (row.keys || []).map((attnum) => {
    if (attnum === 0) return normalizeExpression(exprs[expr++] ?? "")
    return String((row.cols || [])[plain++] ?? "").toLowerCase()
  })
}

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
    } else if (!serial && column.default !== undefined && actual.def !== null) {
      if (normalizeExpression(column.default) !== normalizeExpression(actual.def)) {
        add(table, "default-value", name + ": schema default=" + column.default + ", database default=" + actual.def)
      }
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

  // Unique constraints: the column set, both directions, and the name of
  // the constraint matched on that set. Name-only drift (#1264) is invisible
  // to a column-set comparison and surfaces later as rename noise in an
  // unrelated generate, so the name is part of the comparison.
  const declaredUnique = Object.values(definition.uniqueConstraints || {})
  const actualUniqueRows = dbUniqueConstraints[table] || []
  const actualUnique = actualUniqueRows.map((u) => sortedColumns(u.cols))
  for (const u of declaredUnique) {
    const cols = sortedColumns(u.columns)
    const match = actualUniqueRows.find((a) => sortedColumns(a.cols) === cols)
    if (!match) {
      add(table, "missing-unique", "(" + cols + ") is declared in the schema and absent from the migrations")
    } else if (u.name && match.name !== u.name) {
      add(table, "unique-name",
        "(" + cols + "): schema constraint " + u.name + ", database constraint " + match.name)
    }
  }
  for (const cols of actualUnique) {
    if (!declaredUnique.some((u) => sortedColumns(u.columns) === cols)) {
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

  // Check constraints: the normalised expression, both directions. Names are
  // not compared, like unique constraints.
  const declaredChecks = Object.values(definition.checkConstraints || {})
  const declaredCheckNames = new Set(declaredChecks.map((c) => table + ":" + (c.name || "")))
  const actualChecks = dbChecks[table] || []
  const usedChecks = new Set()
  for (const chk of declaredChecks) {
    const value = normalizeExpression(chk.value)
    const found = actualChecks.findIndex((a, i) => !usedChecks.has(i) && normalizeExpression(a.def) === value)
    if (found === -1) {
      add(table, "missing-check", (chk.name || "?") + " " + (chk.value || "") + " is declared in the schema and absent from the migrations")
    } else {
      usedChecks.add(found)
    }
  }
  for (let i = 0; i < actualChecks.length; i++) {
    if (usedChecks.has(i)) continue
    const actual = actualChecks[i]
    // Migration-only checks the schema does not declare (see the header):
    // not compared until the schema declares them. The skip stops applying
    // the moment a check of that name is declared for the table.
    if (UNDECLARED_MIGRATION_CHECKS.has(table + ":" + (actual.name || "")) &&
        !declaredCheckNames.has(table + ":" + (actual.name || ""))) {
      continue
    }
    add(table, "extra-check", (actual.name || "?") + " " + (actual.def || "") + " exists in the migrations and not in the schema")
  }

  // Indexes that do not back a primary key or a unique constraint: the ordered
  // key first, then uniqueness, access method and partial predicate as
  // attributes of the matched index. Names are not compared.
  const declaredIndexes = Object.values(definition.indexes || {})
  const actualIndexes = dbIndexes[table] || []
  const usedIndexes = new Set()
  for (const index of declaredIndexes) {
    const key = snapshotIndexKey(index).join("\n")
    const found = actualIndexes.findIndex((a, i) => !usedIndexes.has(i) && dbIndexKey(a).join("\n") === key)
    if (found === -1) {
      const cols = snapshotIndexKey(index).join(", ")
      add(table, "missing-index",
        (index.name || "?") + " (" + cols + ")" + (index.isUnique ? " unique" : "") +
        " method " + (index.method || "btree") +
        (index.where ? " where " + index.where : "") +
        " is declared in the schema and absent from the migrations")
      continue
    }
    usedIndexes.add(found)
    const a = actualIndexes[found]
    if (Boolean(a.uniq) !== Boolean(index.isUnique)) {
      add(table, "index-uniqueness", (index.name || "?") + ": schema unique=" + Boolean(index.isUnique) + ", database unique=" + Boolean(a.uniq))
    }
    const schemaMethod = String(index.method || "btree").toLowerCase()
    const actualMethod = String(a.method || "btree").toLowerCase()
    if (schemaMethod !== actualMethod) {
      add(table, "index-method", (index.name || "?") + ": schema method=" + schemaMethod + ", database method=" + actualMethod)
    }
    const schemaPred = index.where ? normalizeExpression(index.where) : null
    const actualPred = a.pred ? normalizeExpression(a.pred) : null
    if (schemaPred !== actualPred) {
      add(table, "index-predicate", (index.name || "?") + ": schema where=" + (index.where || "none") + ", database where=" + (a.pred || "none"))
    }
  }
  for (let i = 0; i < actualIndexes.length; i++) {
    if (!usedIndexes.has(i)) {
      const a = actualIndexes[i]
      const cols = dbIndexKey(a).join(", ")
      add(table, "extra-index",
        (a.name || "?") + " (" + cols + ")" + (a.uniq ? " unique" : "") +
        " method " + (a.method || "btree") + (a.pred ? " where " + a.pred : "") +
        " exists in the migrations and not in the schema")
    }
  }
}
for (const table of Object.keys(dbColumns)) {
  if (!(table in snapshotTables)) add(table, "extra-table", "created by the migrations and not declared in the schema")
}

// Enums: the name and the ordered values, both directions.
const snapshotEnums = {}
for (const [key, value] of Object.entries(snapshot.enums || {})) snapshotEnums[key.replace(/^public\./, "")] = value
for (const [name, en] of Object.entries(snapshotEnums)) {
  const actual = dbEnums[name]
  if (!actual) {
    add(name, "missing-enum", "declared in the schema, no enum type is created by the migrations")
    continue
  }
  if ((en.values || []).join("\n") !== (actual || []).join("\n")) {
    add(name, "enum-values", "schema (" + (en.values || []).join(", ") + "), database (" + (actual || []).join(", ") + ")")
  }
}
for (const name of Object.keys(dbEnums)) {
  if (!(name in snapshotEnums)) add(name, "extra-enum", "created by the migrations and not declared in the schema")
}

console.log(
  "applied " + applied + " statements from " + journal.entries.length + " migrations, compared " +
    Object.keys(snapshotTables).length + " tables against " + snapshots[snapshots.length - 1] +
    (baseline === null
      ? ""
      : " (journal split at " + baseline.tag + ": " + appliedBaseline + " statements before it, " +
        (applied - appliedBaseline) + " on top of it)")
)
if (divergences.length === 0) {
  console.log("no divergences between the migrations and the schema")
} else {
  for (const d of divergences) console.log("[" + d.kind + "] " + d.table + ": " + d.detail)
  console.error(divergences.length + " divergence(s) between the migrations and the schema")
  process.exitCode = 1
}
