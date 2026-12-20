import { describe, it } from "node:test"
import assert from "node:assert/strict"

import { compareLedger, formatReport, parseApplied } from "./check-migration-ledger.mjs"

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
