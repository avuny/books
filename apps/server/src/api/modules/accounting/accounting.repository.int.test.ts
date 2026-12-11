import { beforeAll, describe, expect, it } from "vitest"
import { accounts, journalEntries, journalEntryLines } from "@avuny/db"
import { db } from "../../db.js"
import { createAccountingRepository, ledgerLineSelect } from "./accounting.repository.js"
import {
  createTestApp,
  createUserWithOrganization,
  type TestApp,
} from "../../test-support/index.js"

/**
 * #1336 (batch of #1060): the ledger select reads `description` from two joined
 * tables (the journal entry and its line). Every joined column now carries an
 * explicit output name, as a defensive convention: the generated SQL has one
 * unambiguous label per column, so no consumer that reads rows by label can mix
 * one table's value up with another's.
 *
 * Read the value assertions below with their limit, per the review on PR #1079:
 * the mapped Drizzle/Neon path maps rows by selected-field position, so duplicate
 * labels do not collapse there and these assertions would pass on the old select
 * too. They are value-shape coverage, not proof of an old failure. The regression
 * test is the generated-SQL assertion at the bottom of this file: it fails if any
 * required alias is removed. A unit test with a fake repository cannot see any of
 * this: the fake returns whatever shape the test hands it. This one reads through
 * the real join, with the entry and line descriptions deliberately different.
 */
describe("accounting repository against the database", () => {
  let t: TestApp

  beforeAll(async () => {
    t = await createTestApp()
  })

  it("listLedgerLines gives the entry and line descriptions their own values", async () => {
    const { org } = await createUserWithOrganization(t.app)

    // Account, entry and line inserted directly: the join under test is the read,
    // and the posting journey needs period/module arrangement this test does not
    // exercise.
    const [account] = await db
      .insert(accounts)
      .values({
        orgId: org.id,
        code: "1336-LEDGER",
        name: "Ledger alias account",
        type: "ASSET",
        normalBalance: "DEBIT",
      })
      .returning()
    expect(account).toBeDefined()

    const [entry] = await db
      .insert(journalEntries)
      .values({
        orgId: org.id,
        entrySeq: 1336,
        entryNumber: "JE-001336",
        date: "2026-12-01",
        description: "Entry description Alpha",
        status: "POSTED",
        // ck_journal_entry_posted: a non-DRAFT entry must carry posted_at.
        postedAt: new Date("2026-12-01T00:00:00.000Z"),
        currency: org.defaultCurrency,
        sourceType: "MANUAL",
        sourceRef: "REF-1336",
      })
      .returning()
    expect(entry).toBeDefined()

    await db.insert(journalEntryLines).values({
      orgId: org.id,
      journalEntryId: entry!.id,
      lineNo: 1,
      accountId: account!.id,
      description: "Line description Bravo",
      debit: 1500,
      credit: 0,
    })

    const rows = await createAccountingRepository({ db }).listLedgerLines(
      org.id,
      { accountId: account!.id },
      { limit: 10, offset: 0 }
    )
    expect(rows).toHaveLength(1)
    const [row] = rows
    expect(row!.entryDescription).not.toBe(row!.lineDescription)
    expect(row).toMatchObject({
      entryId: entry!.id,
      entryNumber: "JE-001336",
      date: "2026-12-01",
      entryDescription: "Entry description Alpha",
      lineDescription: "Line description Bravo",
      sourceType: "MANUAL",
      sourceRef: "REF-1336",
      // #1348: bigint money columns come back as strings through the raw select.
      debit: "1500",
      credit: "0",
    })
    // #1348: the type must tell the truth about the runtime value, and the
    // consumer's arithmetic is BigInt over these strings — a sum, not a shape.
    expect(typeof row!.debit).toBe("string")
    expect(typeof row!.credit).toBe("string")
    const totalDebit = rows.reduce((n, r) => n + BigInt(r.debit), 0n)
    const totalCredit = rows.reduce((n, r) => n + BigInt(r.credit), 0n)
    expect(totalDebit - totalCredit).toBe(1500n)
  })

  it("the generated SQL carries an explicit alias for every joined column", () => {
    // The regression test for the #1060 convention: built from the repository's own
    // select object (not a copy), so removing an alias from the repository fails
    // this. toSQL() renders the query without executing it, so no database is
    // needed here.
    const ledgerSql = db.select(ledgerLineSelect).from(journalEntryLines).toSQL().sql
    for (const alias of [
      "entry_id",
      "entry_number",
      "entry_date",
      "entry_description",
      "line_description",
      "source_type",
      "source_ref",
      "debit",
      "credit",
    ]) {
      expect(ledgerSql).toContain(`as "${alias}"`)
    }
  })
})
