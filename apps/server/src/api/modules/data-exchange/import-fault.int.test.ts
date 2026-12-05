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
// DONE. The row's claim lease expires and a retry re-executes it; the external id
// recorded on the first pass makes the retried CREATE a no-op duplicate
// (IMPORT_DUPLICATE_EXTERNAL_ID), so exactly one record exists - never two.
describe("crash between write and row DONE is idempotent on retry (integration)", () => {
  let t: TestApp

  beforeAll(async () => {
    t = await createTestApp()
  })

  it("a retried row with a recorded external id creates no duplicate", async () => {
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
    // The retried rows were refused as already-recorded external ids, not re-created.
    expect(step.job.status).toBe("COMPLETED_WITH_ERRORS")
    expect(step.job.failedCount).toBe(2)

    const rejected = expectOk(await owner.api.get(`${base}/${job.id}/rejected`), 200)
    expect(JSON.stringify(rejected)).toContain("IMPORT_DUPLICATE_EXTERNAL_ID")

    // Exactly one record per row: no duplicates were written by the retry.
    const after = expectOk(await owner.api.get<{ items: unknown[] }>(termsApi), 200).items.length
    expect(after).toBe(before + 2)
  })
})
