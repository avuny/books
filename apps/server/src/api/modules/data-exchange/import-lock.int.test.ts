import { createHash } from "node:crypto"
import { beforeAll, describe, expect, it } from "vitest"
import type {
  AdvanceImportResponse,
  ImportJobActionResponse,
  ImportJobDto,
} from "@avuny/contracts"
import {
  createTestApp,
  createUserWithOrganization,
  expectFailure,
  expectOk,
  type TestApp,
} from "../../test-support/index.js"

// AC27: one import per entity at a time - a second job whose lock_key is already
// PROCESSING is refused with IMPORT_LOCKED, and it starts once the first job finishes.
describe("one PROCESSING job per entity (integration)", () => {
  let t: TestApp

  beforeAll(async () => {
    t = await createTestApp()
  })

  it("a second job on the same entity is IMPORT_LOCKED while the first is PROCESSING", async () => {
    const { owner, org } = await createUserWithOrganization(t.app)
    const base = `/dataExchange/organizations/${org.id}/data-exchange/imports`

    const stageJob = async (name: string, symbol: string) => {
      const headers = ["name", "symbol", "type"]
      const rows = [[name, symbol, "count"]]
      const csv = [headers.join(","), ...rows.map((r) => r.join(","))].join("\n")
      const job = expectOk(
        await owner.api.post<ImportJobDto>(base, {
          json: {
            entity: "unit",
            fileName: "units.csv",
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
            entity: "unit",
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
      return job
    }

    const a = await stageJob("Lock Alpha", "lk1")
    const b = await stageJob("Lock Beta", "lk2")

    const startA = expectOk(await owner.api.post<ImportJobActionResponse>(`${base}/${a.id}/start`, { json: {} }), 200)
    expect(startA.job.status).toBe("PROCESSING")

    // Same entity, still PROCESSING: the second job is locked out (AC27).
    expectFailure(
      await owner.api.post(`${base}/${b.id}/start`, { json: {} }),
      409,
      "IMPORT_LOCKED"
    )

    // The lock releases when the first job finishes; the second starts.
    let step: AdvanceImportResponse
    do {
      step = expectOk(await owner.api.post<AdvanceImportResponse>(`${base}/${a.id}/advance`, { json: {} }), 200)
    } while (step.remaining > 0)
    expect(step.job.status).toBe("COMPLETED")

    const startB = expectOk(await owner.api.post<ImportJobActionResponse>(`${base}/${b.id}/start`, { json: {} }), 200)
    expect(startB.job.status).toBe("PROCESSING")
  })
})
