#!/usr/bin/env node
// The deploy ledger guard, by membership rather than by quantity (#1778).
//
// `deploy.yml` used to verify the migration ledger with the newest journal
// timestamp and the row count, both compared with `-lt`. A ledger that
// matched in number but differed in membership passed, and an extra row —
// a migration applied that the journal does not carry, the shape of the
// 3 December finding — passed silently. This compares the sets: the hash
// drizzle records for each journal entry (sha256 of its SQL file) against
// the hashes in `drizzle.__drizzle_migrations`. Every journal entry must
// be applied, and every applied row must be a journal entry.
//
// The ledger carries no tag, only `hash` and `created_at` (the journal
// `when` of the entry that produced the row). So a missing entry is named
// by its tag, and an extra row is named by hash and `created_at`, plus
// the journal tag sharing that `when` when one exists — the edited or
// renumbered shape, where the row and the entry are the same migration
// under different bytes.
//
// Membership is a set comparison, not a count: a duplicate applied row of
// a journal hash does not fail the guard (it is reported as a warning),
// because the schema it produced is the journal's schema. The timestamp
// and count checks in `deploy.yml` stay as the fast pre-check; this runs
// after them, still after `db:migrate` and before the Workers deploy.
//
// `--preflight` is the same comparison read-only BEFORE `db:migrate`
// (#1952): the post-migrate guard fired correctly on the v0.11.0 release
// but only after `db:migrate` had already applied the newest entry, so
// production served old code against a moved schema. The preflight
// classifies the difference into a normal pending suffix (journal entries
// newer than the newest applied row — what `db:migrate` is for, passes),
// a historical hole (an unapplied entry at or below the newest applied
// row, which the migrator skips silently forever), and extra applied
// rows. Holes and extras stop the run before any mutation, unless each
// one is named in the reviewed exceptions list
// (`scripts/migration-ledger-exceptions.json`, a tag or a hash plus a
// reason) — never inferred from a timestamp coincidence. Every exception
// allowed is printed, so the log records the decision. The post-migrate
// membership check is unchanged and still runs after a preflight pass.
//
// Usage: node scripts/check-migration-ledger.mjs --applied <file>
//   <file> holds one applied row per line, `hash<TAB>created_at`, as
//   `psql -tA -F $'\t' -c 'select hash, created_at from
//   drizzle.__drizzle_migrations'` prints it. `--journal-dir` overrides
//   the drizzle directory (default `packages/db/drizzle`). Add
//   `--preflight` for the before-migrate classification, and
//   `--exceptions <file>` to override the exceptions list.

import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

/**
 * Compares the journal set against the applied set.
 *
 * `journal` is `[{ tag, when, hash }]`, `applied` is
 * `[{ hash, createdAt }]`. Returns the journal entries with no applied
 * row (`missing`, by tag), the applied rows no journal entry explains
 * (`extra`, each with the journal tag sharing its `createdAt` when one
 * exists), and applied hashes recorded more than once (`duplicates`).
 * `ok` is membership equality; duplicates alone do not break it.
 */
export function compareLedger({ journal, applied }) {
  const appliedHashes = new Set(applied.map((row) => row.hash))
  const journalHashes = new Set(journal.map((entry) => entry.hash))
  const tagByWhen = new Map(journal.map((entry) => [entry.when, entry.tag]))

  const missing = journal
    .filter((entry) => !appliedHashes.has(entry.hash))
    .map((entry) => ({ tag: entry.tag, when: entry.when, hash: entry.hash }))

  const extra = applied
    .filter((row) => !journalHashes.has(row.hash))
    .map((row) => ({
      hash: row.hash,
      createdAt: row.createdAt,
      // A row whose timestamp is a journal entry's `when` but whose hash
      // is not that entry's hash is that migration edited or renumbered
      // after it was applied; name the tag so the row can be found.
      tagAtSameWhen: tagByWhen.get(row.createdAt) ?? null,
    }))

  const counts = new Map()
  for (const row of applied) counts.set(row.hash, (counts.get(row.hash) ?? 0) + 1)
  const duplicates = [...counts.entries()]
    .filter(([, count]) => count > 1)
    .map(([hash, count]) => ({ hash, count }))

  return { ok: missing.length === 0 && extra.length === 0, missing, extra, duplicates }
}

/**
 * Validates the reviewed exceptions list. Each entry names exactly one
 * divergence — a journal `tag` (a historical hole) or an applied `hash`
 * (an extra row) — plus a non-empty `reason` a reviewer read. Anything
 * else throws: a malformed exception must fail the run, never widen it.
 */
export function parseExceptions(text) {
  const parsed = JSON.parse(text)
  if (!Array.isArray(parsed)) {
    throw new Error('migration ledger exceptions must be a JSON array')
  }
  const seen = new Set()
  return parsed.map((entry, index) => {
    const where = `migration ledger exception #${index + 1}`
    if (!entry || typeof entry !== 'object') throw new Error(`${where} is not an object`)
    const hasTag = typeof entry.tag === 'string' && entry.tag.trim() !== ''
    const hasHash = typeof entry.hash === 'string' && entry.hash.trim() !== ''
    if (hasTag === hasHash) throw new Error(`${where} must name exactly one of tag or hash`)
    if (typeof entry.reason !== 'string' || entry.reason.trim() === '') {
      throw new Error(`${where} has no reason — an exception is a reviewed decision, not a silent pass`)
    }
    const key = hasTag ? `tag:${entry.tag}` : `hash:${entry.hash}`
    if (seen.has(key)) throw new Error(`${where} duplicates ${key}`)
    seen.add(key)
    return hasTag
      ? { tag: entry.tag, reason: entry.reason }
      : { hash: entry.hash, reason: entry.reason }
  })
}

/**
 * The before-migrate classification (#1952).
 *
 * `pending` is the normal suffix: unapplied journal entries newer than
 * the newest applied row (every entry, on an empty ledger). `holes` are
 * unapplied entries at or below that row — the migrator runs only
 * entries with `when` greater than the newest applied `created_at`, so
 * a hole is skipped silently forever. `extra` is as in `compareLedger`.
 * A hole or extra row named in `exceptions` moves to `allowed` with its
 * reason; an exception matching nothing is `unused`, reported so the
 * list does not quietly outlive the divergence it was reviewed for.
 * `ok` means nothing unexcepted would be skipped or unexplained, so
 * `db:migrate` may proceed.
 */
export function classifyPreflight({ journal, applied, exceptions = [] }) {
  const { missing, extra, duplicates } = compareLedger({ journal, applied })
  const newestAppliedAt = applied.length === 0 ? null : Math.max(...applied.map((row) => row.createdAt))

  const pending = []
  const holes = []
  for (const entry of missing) {
    if (newestAppliedAt === null || entry.when > newestAppliedAt) pending.push(entry)
    else holes.push({ ...entry, newestAppliedAt })
  }

  const exceptionByTag = new Map(exceptions.filter((e) => e.tag).map((e) => [e.tag, e]))
  const exceptionByHash = new Map(exceptions.filter((e) => e.hash).map((e) => [e.hash, e]))
  const allowed = []
  const unexceptedHoles = holes.filter((hole) => {
    const exception = exceptionByTag.get(hole.tag)
    if (!exception) return true
    allowed.push({ kind: 'hole', tag: hole.tag, when: hole.when, newestAppliedAt, reason: exception.reason })
    return false
  })
  const unexceptedExtra = extra.filter((row) => {
    const exception = exceptionByHash.get(row.hash)
    if (!exception) return true
    allowed.push({ kind: 'extra', hash: row.hash, createdAt: row.createdAt, reason: exception.reason })
    return false
  })
  const usedTags = new Set(allowed.filter((a) => a.kind === 'hole').map((a) => a.tag))
  const usedHashes = new Set(allowed.filter((a) => a.kind === 'extra').map((a) => a.hash))
  const unused = exceptions.filter((e) => (e.tag ? !usedTags.has(e.tag) : !usedHashes.has(e.hash)))

  return {
    ok: unexceptedHoles.length === 0 && unexceptedExtra.length === 0,
    newestAppliedAt,
    pending,
    holes: unexceptedHoles,
    extra: unexceptedExtra,
    allowed,
    unused,
    duplicates,
  }
}

export function formatPreflightReport(
  { ok, newestAppliedAt, pending, holes, extra, allowed, unused, duplicates },
  { journalCount, appliedCount, newestJournalTag },
) {
  const lines = [
    `migration ledger preflight (read-only, before db:migrate): migrations in journal: ${journalCount}, applied rows: ${appliedCount}, newest applied created_at: ${newestAppliedAt ?? 'none'}`,
  ]
  if (pending.length === 0) {
    lines.push(`  pending: 0 entries to apply; newest journal entry is ${newestJournalTag ?? 'none'}`)
  } else {
    const newestPending = pending.reduce((a, b) => (b.when > a.when ? b : a))
    lines.push(
      `  pending: ${pending.length} ${pending.length === 1 ? 'entry' : 'entries'} to apply, newest ${newestPending.tag} (when ${newestPending.when})`,
    )
  }
  for (const hole of holes) {
    lines.push(
      `  hole: ${hole.tag} (when ${hole.when}, hash ${hole.hash}) is not applied and sits at or below the newest applied row (created_at ${hole.newestAppliedAt}); db:migrate would skip it silently`,
    )
  }
  for (const row of extra) {
    const named = row.tagAtSameWhen
      ? ` — same journal timestamp as ${row.tagAtSameWhen}, whose hash differs (edited or renumbered after applying?)`
      : ' — no journal entry carries that timestamp'
    lines.push(`  extra: applied hash ${row.hash} (created_at ${row.createdAt}) is not in the journal${named}`)
  }
  for (const entry of allowed) {
    const named =
      entry.kind === 'hole'
        ? `hole ${entry.tag} (when ${entry.when}, newest applied created_at ${entry.newestAppliedAt})`
        : `extra applied hash ${entry.hash} (created_at ${entry.createdAt})`
    lines.push(`  exception allowed: ${named} — ${entry.reason}`)
  }
  for (const entry of unused) {
    lines.push(
      `  warning: exception for ${entry.tag ? `tag ${entry.tag}` : `hash ${entry.hash}`} matches no current divergence; remove it or re-review it`,
    )
  }
  for (const dup of duplicates) {
    lines.push(`  warning: applied hash ${dup.hash} is recorded ${dup.count} times; membership still matches`)
  }
  lines.push(
    ok
      ? 'migration ledger preflight passed; db:migrate may proceed'
      : '::error::The migration ledger diverges from the journal before db:migrate. Not migrating, not deploying.',
  )
  return lines.join('\n')
}

/** The journal as `[{ tag, when, hash }]`, hashing each entry's SQL file. */
export function readJournal(dir) {
  const journal = JSON.parse(readFileSync(join(dir, 'meta', '_journal.json'), 'utf8'))
  return journal.entries.map((entry) => ({
    tag: entry.tag,
    when: entry.when,
    hash: createHash('sha256').update(readFileSync(join(dir, `${entry.tag}.sql`))).digest('hex'),
  }))
}

/** Applied rows from `hash<TAB>created_at` lines; blank lines are ignored. */
export function parseApplied(text) {
  return text
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const [hash, createdAt] = line.split('\t')
      if (!hash || createdAt === undefined || !/^\d+$/.test(createdAt.trim())) {
        throw new Error(`cannot read applied row "${line}" — expected hash<TAB>created_at`)
      }
      return { hash: hash.trim(), createdAt: Number(createdAt) }
    })
}

export function formatReport({ ok, missing, extra, duplicates }, { journalCount, appliedCount }) {
  const lines = [`migrations in journal: ${journalCount}, applied rows: ${appliedCount}`]
  for (const entry of missing) {
    lines.push(`  missing: ${entry.tag} (when ${entry.when}, hash ${entry.hash}) is in the journal but not applied`)
  }
  for (const row of extra) {
    const named = row.tagAtSameWhen
      ? ` — same journal timestamp as ${row.tagAtSameWhen}, whose hash differs (edited or renumbered after applying?)`
      : ' — no journal entry carries that timestamp'
    lines.push(`  extra: applied hash ${row.hash} (created_at ${row.createdAt}) is not in the journal${named}`)
  }
  for (const dup of duplicates) {
    lines.push(`  warning: applied hash ${dup.hash} is recorded ${dup.count} times; membership still matches`)
  }
  lines.push(
    ok
      ? 'migration ledger membership matches the journal'
      : '::error::The migration ledger does not match the journal by membership. Not deploying.',
  )
  return lines.join('\n')
}

if (process.argv[1] && process.argv[1].endsWith('check-migration-ledger.mjs')) {
  const args = process.argv.slice(2)
  const valueOf = (flag) => {
    const at = args.indexOf(flag)
    return at === -1 ? null : args[at + 1]
  }
  const appliedPath = valueOf('--applied')
  if (!appliedPath) {
    console.error(
      'usage: node scripts/check-migration-ledger.mjs --applied <file> [--journal-dir <dir>] [--preflight [--exceptions <file>]]',
    )
    process.exit(2)
  }
  const journal = readJournal(valueOf('--journal-dir') ?? 'packages/db/drizzle')
  const applied = parseApplied(readFileSync(appliedPath, 'utf8'))
  if (args.includes('--preflight')) {
    const exceptionsPath =
      valueOf('--exceptions') ?? fileURLToPath(new URL('./migration-ledger-exceptions.json', import.meta.url))
    const exceptions = parseExceptions(readFileSync(exceptionsPath, 'utf8'))
    const result = classifyPreflight({ journal, applied, exceptions })
    const newestJournalTag =
      journal.length === 0 ? null : journal.reduce((a, b) => (b.when > a.when ? b : a)).tag
    console.log(
      formatPreflightReport(result, {
        journalCount: journal.length,
        appliedCount: applied.length,
        newestJournalTag,
      }),
    )
    process.exit(result.ok ? 0 : 1)
  }
  const result = compareLedger({ journal, applied })
  console.log(formatReport(result, { journalCount: journal.length, appliedCount: applied.length }))
  process.exit(result.ok ? 0 : 1)
}
