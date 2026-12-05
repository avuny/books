import { createHash } from "node:crypto"
import { eq } from "drizzle-orm"
import { importRows } from "@avuny/db"
import { beforeAll, describe, expect, it, vi } from "vitest"
import type {
  AdvanceImportResponse,
  ImportJobActionResponse,
  ImportJobDto,
} from "@avuny/contracts"
import {
  createTestApp,
  createUserWithOrganization,
  expectOk,
  type TestApp,
} from "../../test-support/index.js"

// AC4: the worker dies after the row's write committed but before the row was marked
// DONE. The row's claim lease expires and the retry re-claims it; the recovery path
// (import.md "Crash recovery", R10) finds the external id recorded by the interrupted
// attempt and marks the row DONE flagged IMPORT_RECOVERED instead of re-writing it, so
// exactly one record exists - never two - and the run does not report a false failure.
describe("crash between write and row DONE recovers the row on retry (integration)", () => {
  let t: TestApp

  beforeAll(async () => {
    t = await createTestApp()
  })

  it("a reclaimed row with a recorded external id ends DONE flagged RECOVERED", async () => {
    const { owner, org } = await createUserWithOrganization(t.app)
    const termsApi = `/api/paymentTerm/organizations/${org.id}/payment-terms?pageSize=100`

    const headers = ["name", "days", "externalId"]
    const rows = [
      ["Fault Alpha", "30", "FLT-1"],
      ["Fault Beta", "60", "FLT-2"],
    ]
    const csv = [headers.join(","), ...rows.map((r) => r.join(","))].join("\n")

    const base = `/dataExchange/organizations/${org.id}/data-exchange/imports`
    const job = expectOk(
      await owner.api.post<ImportJobDto>(base, {
        json: {
          entity: "payment_term",
          fileName: "terms.csv",
          fileSize: csv.length,
          fileSha256: createHash("sha256").update(csv).digest("hex"),
          parseSettings: { format: "csv" },
          mode: "UPSERT",
        },
      }),
      201
    )
    expectOk(
      await owner.api.post(`${base}/${job.id}/rows`, { json: { headers, rows, startRowNo: 1, done: true } }),
      200
    )
    expectOk(
      await owner.api.put(`${base}/${job.id}/mapping`, {
        json: {
          version: 1,
          entity: "payment_term",
          source: { system: "generic" },
          format: {},
          rules: headers.map((h) => ({ target: h, from: { column: h }, steps: [] })),
        },
      }),
      200
    )
    let validation
    do {
      validation = expectOk(await owner.api.post(`${base}/${job.id}/validate`, { json: {} }), 200)
    } while ((validation as { done?: boolean }).done === false)

    const before = expectOk(await owner.api.get<{ items: unknown[] }>(termsApi), 200).items.length

    const start = expectOk(await owner.api.post<ImportJobActionResponse>(`${base}/${job.id}/start`, { json: {} }), 200)
    expect(start.job.status).toBe("PROCESSING")

    // Fault injection: die while persisting the row outcomes - after every row write in
    // the chunk has committed, before any row is marked DONE.
    const { getDataExchangeRepository } = await import("./deps.js")
    const repo = getDataExchangeRepository()
    const spy = vi.spyOn(repo, "saveExecution").mockRejectedValueOnce(new Error("simulated crash between commit and DONE"))
    const crashed = await owner.api.post(`${base}/${job.id}/advance`, { json: {} })
    expect(crashed.status).toBe(500)
    expect((crashed.body as { success: boolean }).success).toBe(false)
    expect((crashed.body as { code: string }).code).toBe("SERVER_ERROR")
    spy.mockRestore()

    // The writes did commit, and the rows are still claimed (not DONE).
    const mid = expectOk(await owner.api.get<{ items: unknown[] }>(termsApi), 200).items.length
    expect(mid).toBe(before + 2)

    // The crashed worker's lease expires (LEASE_SECONDS), so a retry can re-claim the rows.
    const { db } = await import("../../db.js")
    await db
      .update(importRows)
      .set({ lockedUntil: new Date(Date.now() - 60_000) })
      .where(eq(importRows.jobId, job.id))

    const step = expectOk(await owner.api.post<AdvanceImportResponse>(`${base}/${job.id}/advance`, { json: {} }), 200)
    expect(step.remaining).toBe(0)
    // The reclaimed rows were recovered, not re-written and not failed.
    expect(step.job.status).toBe("COMPLETED")
    expect(step.job.failedCount).toBe(0)
    expect(step.job.createdCount).toBe(2)

    // Both rows ended DONE, flagged IMPORT_RECOVERED, pointing at the record the crashed
    // attempt wrote.
    const done = await db
      .select({ status: importRows.status, issues: importRows.issues, resultId: importRows.resultId })
      .from(importRows)
      .where(eq(importRows.jobId, job.id))
    expect(done.length).toBe(2)
    for (const r of done) {
      expect(r.status).toBe("DONE")
      expect(r.resultId).toBeTruthy()
      expect(r.issues.some((i) => i.code === "IMPORT_RECOVERED")).toBe(true)
    }

    // Exactly one record per row: no duplicates were written by the retry.
    const after = expectOk(await owner.api.get<{ items: unknown[] }>(termsApi), 200).items.length
    expect(after).toBe(before + 2)
  })
})
