import { beforeAll, describe, expect, it } from "vitest"
import type { AdvanceImportResponse, ImportJobActionResponse } from "@avuny/contracts"
import { DataExchangeErrorCode } from "@avuny/contracts"
import {
  createTestApp,
  createUserWithOrganization,
  expectFailure,
  expectOk,
  type TestApp,
} from "../../test-support/index.js"
import { createDataExchangeRepository } from "./data-exchange.repository.js"

// AC17: cancel during a multi-chunk job stops after the current chunk. The
// advance chunk is 25 rows, so 60 rows span three chunks; cancelling after the
// first advance must stop any further rows from being written.
describe("import cancel (integration)", () => {
  let t: TestApp
  let repo: ReturnType<typeof createDataExchangeRepository>

  beforeAll(async () => {
    t = await createTestApp()
    const db = (await import("../../db.js")).db
    repo = createDataExchangeRepository({ db })
  })

  it("a cancelled multi-chunk import writes no further rows", async () => {
    const { owner, org } = await createUserWithOrganization(t.app)
    const job = await repo.insertJob({
      orgId: org.id,
      createdBy: owner.id,
      entity: "unit",
      lockKey: "unit",
      status: "PROCESSING",
      startedAt: new Date(),
      lastAdvanceAt: new Date(),
    } as never)
    const total = 60
    await repo.insertRows(
      Array.from({ length: total }, (_, i) => ({
        orgId: org.id,
        jobId: job.id,
        rowNo: i + 1,
        source: { name: `Cancel ${i + 1}` },
        input: { name: `Cancel ${i + 1}`, symbol: `cn${i + 1}`, type: "count" },
      }))
    )

    const base = `/dataExchange/organizations/${org.id}/data-exchange/imports/${job.id}`
    const first = expectOk(await owner.api.post<AdvanceImportResponse>(`${base}/advance`, { json: {} }), 200)
    expect(first.job.status).toBe("PROCESSING")
    expect(first.processed).toBe(25)
    expect(first.remaining).toBe(35)

    const cancelled = expectOk(await owner.api.post<ImportJobActionResponse>(`${base}/cancel`, { json: {} }), 200)
    expect(cancelled.job.status).toBe("CANCELLED")

    // The current chunk already finished; nothing more may run.
    expectFailure(
      await owner.api.post(`${base}/advance`, { json: {} }),
      409,
      DataExchangeErrorCode.IMPORT_INVALID_STATE
    )
    expect(await repo.remainingRows(org.id, job.id)).toBe(35)
  })
})
