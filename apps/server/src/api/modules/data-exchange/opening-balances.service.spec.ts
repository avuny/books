import { describe, expect, it } from "vitest"
import type { ImportJob, ImportRow } from "@avuny/db"
import { openingBalancesDescriptor } from "./descriptors/opening-balances.js"
import { createOpeningBalanceMethods, summarizeOpeningBalances } from "./opening-balances.service.js"
import type { DataExchangeRepository, RowExecution } from "./data-exchange.types.js"

const ORG = "11111111-1111-4111-8111-111111111111"
const ME = "22222222-2222-4222-8222-222222222222"
const JOB = "33333333-3333-4333-8333-333333333333"
const PHRASE = "POST OPENING BALANCES"

function setup(over: Partial<ImportJob> = {}, rows: Record<string, unknown>[] = [{ accountId: "a1", debit: "500", credit: "0" }, { accountId: "a2", debit: "0", credit: "200" }], allowed = true, postFails = false) {
  let job = {
    id: JOB, orgId: ORG, entity: "opening_balance", status: "READY", createdBy: ME, mappingVersion: 1, validatedMappingVersion: 1,
    invalidRows: 0, createdAt: new Date(), updatedAt: new Date(), lastAdvanceAt: null, startedAt: null, finishedAt: null, expiresAt: new Date(), parseSettings: {}, options: {}, ...over,
  } as unknown as ImportJob
  const staged = rows.map((input, i) => ({ id: `r${i}`, rowNo: i + 1, input, action: "CREATE" }) as unknown as ImportRow)
  const saved: RowExecution[] = []
  const posts: unknown[] = []
  const repo = {
    listRowsAfter: async (_o: string, _j: string, after: number) => staged.filter((r) => r.rowNo > after),
    transition: async (_o: string, _j: string, from: string[], to: string) => {
      if (!from.includes(job.status)) return { ok: false, reason: "invalid_state" }
      job = { ...job, status: to } as ImportJob
      return { ok: true, job }
    },
    saveExecution: async (_o: string, _j: string, rs: RowExecution[]) => void saved.push(...rs),
  } as unknown as DataExchangeRepository
  const methods = createOpeningBalanceMethods({
    repo,
    now: () => new Date(),
    can: async () => allowed,
    loadVisible: async () => ({ ok: true, job }),
    postOpeningBalances: async (_a, _o, input) => {
      posts.push(input)
      return postFails ? { success: false, error: "ACCOUNT_INACTIVE", msg: "inactive" } : { success: true, data: { id: "je1" } }
    },
  })
  return { methods, saved, posts, status: () => job.status }
}

describe("summarizeOpeningBalances", () => {
  it("puts the balancing line on the lighter side", () => {
    expect(summarizeOpeningBalances([{ debit: "500", credit: "0" }, { debit: "0", credit: "200" }])).toMatchObject({ equitySide: "CREDIT", equityAmount: 300n })
    expect(summarizeOpeningBalances([{ debit: "0", credit: "900" }])).toMatchObject({ equitySide: "DEBIT", equityAmount: 900n })
    expect(summarizeOpeningBalances([{ debit: "5", credit: "5" }]).equitySide).toBe("NONE")
  })
})

describe("opening balance descriptor", () => {
  const v = (row: Record<string, unknown>) => openingBalancesDescriptor.validate(row)
  it("accepts a debit or a credit", () => {
    expect(v({ accountId: "a", debit: "10" }).ok).toBe(true)
    expect(v({ accountId: "a", credit: "10" }).ok).toBe(true)
  })
  it("rejects both sides, neither side and non-integer amounts", () => {
    expect(v({ accountId: "a", debit: "1", credit: "1" }).ok).toBe(false)
    expect(v({ accountId: "a" }).ok).toBe(false)
    expect(v({ accountId: "a", debit: "1.5" }).ok).toBe(false)
  })
  it("has no row writer key in the export list", () => {
    expect(openingBalancesDescriptor.targets.every((t) => t.exportable === false)).toBe(true)
  })
})

describe("opening balances preview and post", () => {
  it("previews totals and the phrase", async () => {
    const r = (await setup().methods.getOpeningBalancesPreview(ME, ORG, JOB)) as { data: { totalDebit: string; totalCredit: string; ready: boolean; confirmationPhrase: string } }
    expect(r.data).toMatchObject({ totalDebit: "500", totalCredit: "200", ready: true, confirmationPhrase: PHRASE })
  })
  it("is not ready while invalid rows remain", async () => {
    const r = (await setup({ invalidRows: 2 }).methods.getOpeningBalancesPreview(ME, ORG, JOB)) as { data: { ready: boolean; blockers: string[] } }
    expect(r.data.ready).toBe(false)
    expect(r.data.blockers.length).toBeGreaterThan(0)
  })
  it("refuses without the typed phrase and posts nothing", async () => {
    const s = setup()
    const r = await s.methods.postOpeningBalancesImport(ME, ORG, JOB, { date: "2026-01-01", confirmation: "post" })
    expect(r).toMatchObject({ success: false, error: "IMPORT_CONFIRMATION_REQUIRED" })
    expect(s.posts).toHaveLength(0)
    expect(s.status()).toBe("READY")
  })
  it("refuses a user without the keys", async () => {
    const s = setup({}, undefined, false)
    expect(await s.methods.postOpeningBalancesImport(ME, ORG, JOB, { date: "2026-01-01", confirmation: PHRASE })).toMatchObject({ success: false, error: "DATA_EXCHANGE_FORBIDDEN" })
  })
  it("refuses a file with invalid rows", async () => {
    const s = setup({ invalidRows: 1 })
    expect(await s.methods.postOpeningBalancesImport(ME, ORG, JOB, { date: "2026-01-01", confirmation: PHRASE })).toMatchObject({ success: false })
    expect(s.posts).toHaveLength(0)
  })
  it("posts all rows as one entry and completes the job", async () => {
    const s = setup()
    const r = await s.methods.postOpeningBalancesImport(ME, ORG, JOB, { date: "2026-01-01", confirmation: PHRASE })
    expect(r).toMatchObject({ success: true, data: { journalEntryId: "je1" } })
    expect(s.posts).toHaveLength(1)
    expect((s.posts[0] as { lines: unknown[] }).lines).toHaveLength(2)
    expect(s.saved.every((x) => x.ok)).toBe(true)
    expect(s.status()).toBe("COMPLETED")
  })
  it("fails the job when the books reject the entry", async () => {
    const s = setup({}, undefined, true, true)
    const r = await s.methods.postOpeningBalancesImport(ME, ORG, JOB, { date: "2026-01-01", confirmation: PHRASE })
    expect(r).toMatchObject({ success: false, error: "IMPORT_POST_REJECTED" })
    expect(s.status()).toBe("FAILED")
    expect(s.saved.every((x) => !x.ok)).toBe(true)
  })
})
