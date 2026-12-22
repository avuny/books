import { describe, it } from "node:test"
import assert from "node:assert/strict"

import {
  classifyPreflight,
  compareLedger,
  formatPreflightReport,
  formatReport,
  parseApplied,
  parseExceptions,
} from "./check-migration-ledger.mjs"

// A fixture journal and ledger, never production (#1778). Hashes are
// stand-ins for the sha256 of each SQL file; `when`/`createdAt` pair the
// way drizzle records them.
const journal = [
  { tag: "0000_first", when: 1000, hash: "hash-first" },
  { tag: "0001_second", when: 2000, hash: "hash-second" },
  { tag: "0002_third", when: 3000, hash: "hash-third" },
]
const appliedAll = [
  { hash: "hash-first", createdAt: 1000 },
  { hash: "hash-second", createdAt: 2000 },
  { hash: "hash-third", createdAt: 3000 },
]

describe("compareLedger — membership, not count (#1778)", () => {
  it("passes when the applied set is the journal set", () => {
    const result = compareLedger({ journal, applied: appliedAll })
    assert.equal(result.ok, true)
    assert.deepEqual(result.missing, [])
    assert.deepEqual(result.extra, [])
  })

  it("fails on an extra applied row and names it by hash and timestamp", () => {
    const applied = [...appliedAll, { hash: "hash-rogue", createdAt: 4000 }]
    const result = compareLedger({ journal, applied })
    assert.equal(result.ok, false)
    assert.deepEqual(result.missing, [])
    assert.deepEqual(result.extra, [{ hash: "hash-rogue", createdAt: 4000, tagAtSameWhen: null }])
    const report = formatReport(result, { journalCount: journal.length, appliedCount: applied.length })
    assert.ok(report.includes("extra: applied hash hash-rogue (created_at 4000)"))
  })

  it("fails on a missing tag and names the tag", () => {
    const applied = appliedAll.filter((row) => row.hash !== "hash-second")
    const result = compareLedger({ journal, applied })
    assert.equal(result.ok, false)
    assert.deepEqual(result.missing, [{ tag: "0001_second", when: 2000, hash: "hash-second" }])
    assert.deepEqual(result.extra, [])
    const report = formatReport(result, { journalCount: journal.length, appliedCount: applied.length })
    assert.ok(report.includes("missing: 0001_second"))
  })

  it("passes when membership matches even though the counts disagree", () => {
    // A duplicate applied row: the old count check read this as a
    // mismatch (or, with `-lt`, as fine for the wrong reason). The set
    // is the journal's set, so it passes, with the duplicate reported.
    const applied = [...appliedAll, { hash: "hash-second", createdAt: 2000 }]
    const result = compareLedger({ journal, applied })
    assert.equal(result.ok, true)
    assert.deepEqual(result.duplicates, [{ hash: "hash-second", count: 2 }])
  })

  it("fails a swapped membership at equal count and equal newest timestamp", () => {
    // The case the old guard could not see: same number of rows, same
    // maximum created_at, different migrations.
    const applied = [
      { hash: "hash-first", createdAt: 1000 },
      { hash: "hash-other", createdAt: 2000 },
      { hash: "hash-third", createdAt: 3000 },
    ]
    const result = compareLedger({ journal, applied })
    assert.equal(result.ok, false)
    assert.deepEqual(result.missing.map((entry) => entry.tag), ["0001_second"])
    assert.deepEqual(result.extra, [{ hash: "hash-other", createdAt: 2000, tagAtSameWhen: "0001_second" }])
  })

  it("names the journal tag an extra row shares a timestamp with", () => {
    // Edited or renumbered after applying: the row's created_at is the
    // entry's when, but the bytes — and so the hash — moved.
    const applied = [...appliedAll, { hash: "hash-second-before-edit", createdAt: 2000 }]
    const result = compareLedger({ journal, applied })
    assert.equal(result.ok, false)
    assert.equal(result.extra[0].tagAtSameWhen, "0001_second")
    const report = formatReport(result, { journalCount: journal.length, appliedCount: applied.length })
    assert.ok(report.includes("same journal timestamp as 0001_second"))
  })
})

describe("parseApplied", () => {
  it("reads hash<TAB>created_at lines and ignores blank lines", () => {
    assert.deepEqual(parseApplied("hash-first\t1000\n\nhash-second\t2000\n"), [
      { hash: "hash-first", createdAt: 1000 },
      { hash: "hash-second", createdAt: 2000 },
    ])
  })

  it("refuses a row it cannot read instead of guessing", () => {
    assert.throws(() => parseApplied("hash-first\n"), /cannot read applied row/)
    assert.throws(() => parseApplied("hash-first\tnot-a-time\n"), /cannot read applied row/)
  })
})

describe("classifyPreflight — read-only, before db:migrate (#1952)", () => {
  const reportFor = (result, applied) =>
    formatPreflightReport(result, {
      journalCount: journal.length,
      appliedCount: applied.length,
      newestJournalTag: "0002_third",
    })

  it("passes a normal pending suffix and prints the count and newest tag", () => {
    const applied = appliedAll.slice(0, 1)
    const result = classifyPreflight({ journal, applied })
    assert.equal(result.ok, true)
    assert.deepEqual(result.pending.map((entry) => entry.tag), ["0001_second", "0002_third"])
    assert.deepEqual(result.holes, [])
    const report = reportFor(result, applied)
    assert.ok(report.includes("pending: 2 entries to apply, newest 0002_third"))
  })

  it("passes an empty ledger as all-pending (a fresh database)", () => {
    const result = classifyPreflight({ journal, applied: [] })
    assert.equal(result.ok, true)
    assert.equal(result.newestAppliedAt, null)
    assert.equal(result.pending.length, journal.length)
  })

  it("passes when nothing is pending and names the newest journal entry", () => {
    const result = classifyPreflight({ journal, applied: appliedAll })
    assert.equal(result.ok, true)
    assert.deepEqual(result.pending, [])
    assert.ok(reportFor(result, appliedAll).includes("pending: 0 entries to apply; newest journal entry is 0002_third"))
  })

  it("fails a historical hole, naming the tag and both timestamps", () => {
    const applied = appliedAll.filter((row) => row.hash !== "hash-second")
    const result = classifyPreflight({ journal, applied })
    assert.equal(result.ok, false)
    assert.deepEqual(result.pending, [])
    assert.deepEqual(result.holes, [
      { tag: "0001_second", when: 2000, hash: "hash-second", newestAppliedAt: 3000 },
    ])
    const report = reportFor(result, applied)
    assert.ok(report.includes("hole: 0001_second (when 2000"))
    assert.ok(report.includes("newest applied row (created_at 3000)"))
    assert.ok(report.includes("Not migrating"))
  })

  it("treats an unapplied entry at the newest applied timestamp as a hole, not pending", () => {
    // The migrator runs only `when` greater than the newest applied
    // created_at, so equality is skipped forever too.
    const sameWhen = [...journal, { tag: "0003_same_when", when: 3000, hash: "hash-same-when" }]
    const result = classifyPreflight({ journal: sameWhen, applied: appliedAll })
    assert.equal(result.ok, false)
    assert.deepEqual(result.holes.map((hole) => hole.tag), ["0003_same_when"])
    assert.deepEqual(result.pending, [])
  })

  it("fails an extra applied row, naming hash, created_at and the tag sharing that when", () => {
    const applied = [...appliedAll, { hash: "hash-rogue", createdAt: 2000 }]
    const result = classifyPreflight({ journal, applied })
    assert.equal(result.ok, false)
    assert.deepEqual(result.extra, [{ hash: "hash-rogue", createdAt: 2000, tagAtSameWhen: "0001_second" }])
    const report = reportFor(result, applied)
    assert.ok(report.includes("extra: applied hash hash-rogue (created_at 2000)"))
    assert.ok(report.includes("same journal timestamp as 0001_second"))
  })

  it("allows only the divergences the reviewed exceptions name, and prints each with its reason", () => {
    const applied = [
      { hash: "hash-first", createdAt: 1000 },
      { hash: "hash-third", createdAt: 3000 },
      { hash: "hash-rogue", createdAt: 2500 },
    ]
    const exceptions = parseExceptions(
      JSON.stringify([
        { tag: "0001_second", reason: "restored by a later entry; reviewed 2026-12-21" },
        { hash: "hash-rogue", reason: "renumbered before the journal froze; reviewed 2026-12-21" },
      ]),
    )
    const result = classifyPreflight({ journal, applied, exceptions })
    assert.equal(result.ok, true)
    assert.deepEqual(result.holes, [])
    assert.deepEqual(result.extra, [])
    assert.equal(result.allowed.length, 2)
    const report = reportFor(result, applied)
    assert.ok(report.includes("exception allowed: hole 0001_second"))
    assert.ok(report.includes("restored by a later entry"))
    assert.ok(report.includes("exception allowed: extra applied hash hash-rogue"))
    assert.ok(report.includes("renumbered before the journal froze"))
  })

  it("does not let an exception for one divergence cover another", () => {
    const applied = appliedAll.filter((row) => row.hash !== "hash-second")
    const exceptions = parseExceptions(JSON.stringify([{ tag: "0002_third", reason: "wrong tag" }]))
    const result = classifyPreflight({ journal, applied, exceptions })
    assert.equal(result.ok, false)
    assert.deepEqual(result.holes.map((hole) => hole.tag), ["0001_second"])
    assert.deepEqual(result.unused, [{ tag: "0002_third", reason: "wrong tag" }])
    assert.ok(reportFor(result, applied).includes("matches no current divergence"))
  })

  it("reproduces the v0.11.0 ledger: two holes and two extra rows stop the run", () => {
    // Deploy run 50696084750 on main a5915c8f (#1952): db:migrate applied
    // 0130_unit_name_ar first, then the membership check found this exact
    // divergence. As a preflight input — newest applied 0130, the two
    // missing entries below it, the two unexplained rows — it must fail
    // before any mutation, naming all four.
    const realJournal = [
      { tag: "0036_platform_audit_truncate_guard", when: 1795815858060, hash: "hash-0036" },
      { tag: "0113_hr_training", when: 1796978067750, hash: "hash-0113" },
      { tag: "0130_unit_name_ar", when: 1797726182679, hash: "hash-0130" },
    ]
    const realApplied = [
      { hash: "f56672e4", createdAt: 1794925777929 },
      { hash: "2c59470e", createdAt: 1796990949760 },
      { hash: "hash-0130", createdAt: 1797726182679 },
    ]
    const result = classifyPreflight({ journal: realJournal, applied: realApplied })
    assert.equal(result.ok, false)
    assert.deepEqual(result.pending, [])
    assert.deepEqual(result.holes.map((hole) => hole.tag), [
      "0036_platform_audit_truncate_guard",
      "0113_hr_training",
    ])
    assert.deepEqual(
      result.extra.map((row) => [row.hash, row.createdAt]),
      [
        ["f56672e4", 1794925777929],
        ["2c59470e", 1796990949760],
      ],
    )
    const report = formatPreflightReport(result, {
      journalCount: realJournal.length,
      appliedCount: realApplied.length,
      newestJournalTag: "0130_unit_name_ar",
    })
    assert.ok(report.includes("hole: 0036_platform_audit_truncate_guard (when 1795815858060"))
    assert.ok(report.includes("hole: 0113_hr_training (when 1796978067750"))
    assert.ok(report.includes("extra: applied hash f56672e4 (created_at 1794925777929)"))
    assert.ok(report.includes("extra: applied hash 2c59470e (created_at 1796990949760)"))
  })
})

describe("parseExceptions", () => {
  it("reads tag and hash exceptions with reasons; an empty list is valid", () => {
    assert.deepEqual(parseExceptions("[]"), [])
    assert.deepEqual(parseExceptions('[{"tag":"0001_second","reason":"reviewed"}]'), [
      { tag: "0001_second", reason: "reviewed" },
    ])
  })

  it("refuses an exception with no reason, both keys, neither key, or a duplicate", () => {
    assert.throws(() => parseExceptions('[{"tag":"0001_second"}]'), /has no reason/)
    assert.throws(() => parseExceptions('[{"tag":"0001_second","reason":"  "}]'), /has no reason/)
    assert.throws(
      () => parseExceptions('[{"tag":"0001_second","hash":"hash-second","reason":"both"}]'),
      /exactly one of tag or hash/,
    )
    assert.throws(() => parseExceptions('[{"reason":"neither"}]'), /exactly one of tag or hash/)
    assert.throws(
      () =>
        parseExceptions(
          '[{"tag":"0001_second","reason":"one"},{"tag":"0001_second","reason":"two"}]',
        ),
      /duplicates tag:0001_second/,
    )
    assert.throws(() => parseExceptions("{}"), /must be a JSON array/)
  })
})
