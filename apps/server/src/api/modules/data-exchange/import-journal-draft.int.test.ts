import { createHash } from "node:crypto"
import { beforeAll, describe, expect, it } from "vitest"
import type {
  AdvanceImportResponse,
  ImportJobActionResponse,
  ImportJobDto,
  JournalEntryDto,
  JournalEntryOffsetListResponse,
} from "@avuny/contracts"
import {
  createTestApp,
  createUserWithOrganization,
  expectOk,
  type TestApp,
} from "../../test-support/index.js"

// Phase 9 (#142), draft-only and balanced-journal guarantees on the real database. A journal_entry
// import makes DRAFT entries only (never posted), and an entry whose debits and credits differ is
// refused whole: its rows fail, no entry is created for it, and a balanced entry in the same file
// is still created.
describe("journal entry import makes balanced drafts only (integration)", () => {
  let t: TestApp

  beforeAll(async () => {
    t = await createTestApp()
  })

  it("creates a DRAFT for the balanced entry and refuses the unbalanced one whole", async () => {
    const { owner, org } = await createUserWithOrganization(t.app)
    const mk = async (code: string, name: string, type: string) =>
      expectOk(
        await owner.api.post<{ id: string }>(`/accounting/organizations/${org.id}/accounts`, {
          json: { code, name, type },
        }),
        201
      ).id
    const cash = await mk("1191", "Import Draft Cash", "ASSET")
    const other = await mk("1192", "Import Draft Other", "ASSET")

    const headers = ["documentKey", "date", "accountId", "debit", "credit"]
    const rows = [
      ["JE-OK", "2026-01-05", cash, "500", ""],
      ["JE-OK", "2026-01-05", other, "", "500"],
      ["JE-BAD", "2026-01-06", cash, "700", ""],
      ["JE-BAD", "2026-01-06", other, "", "600"],
    ]
    const csv = [headers, ...rows].map((r) => r.join(",")).join("\n")

    const base = `/dataExchange/organizations/${org.id}/data-exchange/imports`
    const job = expectOk(
      await owner.api.post<ImportJobDto>(base, {
        json: {
          entity: "journal_entry",
          fileName: "journals.csv",
          fileSize: csv.length,
          fileSha256: createHash("sha256").update(csv).digest("hex"),
          parseSettings: { format: "csv" },
          mode: "CREATE_ONLY",
        },
      }),
      201
    )
    expectOk(
      await owner.api.post(`${base}/${job.id}/rows`, { json: { headers, rows, startRowNo: 1, done: true } }),
      200
    )
    const saved = expectOk(
      await owner.api.put<{ saved: boolean; issues: unknown[] }>(`${base}/${job.id}/mapping`, {
        json: {
          version: 1,
          entity: "journal_entry",
          source: { system: "generic" },
          format: { moneyUnit: "minor" },
          rules: headers.map((h) => ({ target: h, from: { column: h }, steps: [], onEmpty: "ignore" })),
        },
      }),
      200
    )
    // A mapping with issues answers 200 but is not stored; fail here with the issues, not later.
    expect(saved.issues).toEqual([])
    expect(saved.saved).toBe(true)
    let validation
    do {
      validation = expectOk(await owner.api.post(`${base}/${job.id}/validate`, { json: {} }), 200)
    } while ((validation as { done?: boolean }).done === false)

    expectOk(await owner.api.post<ImportJobActionResponse>(`${base}/${job.id}/start`, { json: {} }), 200)
    let step: AdvanceImportResponse
    do {
      step = expectOk(await owner.api.post<AdvanceImportResponse>(`${base}/${job.id}/advance`, { json: {} }), 200)
    } while (step.remaining > 0)

    // One entry was made; the unbalanced one failed as a whole (it has two rows).
    expect(step.job.createdCount).toBe(1)
    expect(step.job.failedCount + step.job.invalidRows).toBeGreaterThan(0)

    const list = expectOk(
      await owner.api.get<JournalEntryOffsetListResponse>(
        `/accounting/organizations/${org.id}/journal-entries?pageSize=100`
      ),
      200
    )
    const imported = list.items.filter((e) => e.date === "2026-01-05" || e.date === "2026-01-06")
    expect(imported).toHaveLength(1)
    expect(imported[0]).toMatchObject({ date: "2026-01-05", status: "DRAFT", postedAt: null })
    // The list totals are zero for a draft; the lines of the entry itself carry the amounts.
    const full = expectOk(
      await owner.api.get<JournalEntryDto>(`/accounting/organizations/${org.id}/journal-entries/${imported[0]!.id}`),
      200
    )
    expect(full.lines).toHaveLength(2)
    expect(full.lines.reduce((n, l) => n + BigInt(l.debit), 0n)).toBe(500n)
    expect(full.lines.reduce((n, l) => n + BigInt(l.credit), 0n)).toBe(500n)
    // No entry of this organization was posted by the import.
    expect(list.items.every((e) => e.status === "DRAFT")).toBe(true)
  })
})
