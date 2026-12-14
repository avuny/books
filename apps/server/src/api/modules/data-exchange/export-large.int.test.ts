import { createHash } from "node:crypto"
import { beforeAll, describe, expect, it } from "vitest"
import { units } from "@avuny/db"
import type { AdvanceExportResponse, ExportJobDto } from "@avuny/contracts"
import {
  createTestApp,
  createUserWithOrganization,
  expectOk,
  type TestApp,
} from "../../test-support/index.js"

describe("export over the advance boundary (integration)", () => {
  let t: TestApp
  let db: Awaited<typeof import("../../db.js")>["db"]

  beforeAll(async () => {
    t = await createTestApp()
    db = (await import("../../db.js")).db
  })

  // rowsPerAdvance is 2,000; a 2,001-row export must span two advances and
  // the assembled file must hold every row. Refs #142 (export coverage gap).
  it("a >2,000-row export spans advance steps and the file holds every row", async () => {
    const { owner, org } = await createUserWithOrganization(t.app)
    const total = 2001
    const rows = Array.from({ length: total }, (_, i) => ({
      orgId: org.id,
      name: `Bulk ${i + 1}`,
      symbol: `b${i + 1}`,
      type: "count" as const,
    }))
    // one insert per 1,000 rows to stay well under the parameter limit
    for (let i = 0; i < rows.length; i += 1000) {
      await db.insert(units).values(rows.slice(i, i + 1000))
    }

    const ex = `/dataExchange/organizations/${org.id}/data-exchange/exports`
    const created = expectOk(
      await owner.api.post<ExportJobDto>(ex, { json: { entity: "unit", format: "csv" } }),
      201
    )

    let progress: AdvanceExportResponse
    let advances = 0
    do {
      progress = expectOk(await owner.api.post<AdvanceExportResponse>(`${ex}/${created.id}/advance`, { json: {} }), 200)
      advances++
    } while (!progress.done)
    expect(advances).toBeGreaterThan(1) // the boundary: more than one advance step
    expect(progress.job.status).toBe("READY")
    expect(progress.job.rowCount).toBe(total)
    expect(progress.job.sha256).toMatch(/^[0-9a-f]{64}$/)

    const file = await owner.api.get(`${ex}/${created.id}/download`)
    expect(file.status).toBe(200)
    const text = String((file.body as { message: string }).message)
    const lines = text.trim().split(/\r?\n/)
    expect(lines[0]).toContain("name,symbol")
    expect(lines.length - 1).toBe(total) // header + every seeded row, none dropped at the boundary
  })

  // AC29: a 50,000-row CSV export completes as a job and downloads intact,
  // with the stored sha256 equal to an independently computed hash of the
  // served bytes. Refs #142.
  it(
    "a 50,000-row export completes and its checksum matches an independent hash (AC29)",
    async () => {
      const { owner, org } = await createUserWithOrganization(t.app)
      const total = 50000
      for (let i = 0; i < total; i += 1000) {
        const rows = Array.from({ length: 1000 }, (_, j) => ({
          orgId: org.id,
          name: `AC29 ${i + j + 1}`,
          symbol: `ac${i + j + 1}`,
          type: "count" as const,
        }))
        await db.insert(units).values(rows)
      }

      const ex = `/dataExchange/organizations/${org.id}/data-exchange/exports`
      const created = expectOk(
        await owner.api.post<ExportJobDto>(ex, { json: { entity: "unit", format: "csv" } }),
        201
      )

      let progress: AdvanceExportResponse
      let advances = 0
      do {
        progress = expectOk(await owner.api.post<AdvanceExportResponse>(`${ex}/${created.id}/advance`, { json: {} }), 200)
        advances++
      } while (!progress.done)
      expect(advances).toBeGreaterThanOrEqual(25) // 50,000 rows at 2,000 rows per advance, plus a finalizing step
      expect(progress.job.status).toBe("READY")
      expect(progress.job.rowCount).toBe(total)

      const file = await owner.api.get(`${ex}/${created.id}/download`)
      expect(file.status).toBe(200)
      const text = String((file.body as { message: string }).message)
      const lines = text.trim().split(/\r?\n/)
      expect(lines[0]).toContain("name,symbol")
      expect(lines.length - 1).toBe(total)
      // res.text() strips the UTF-8 BOM the CSV writer prepends; add it back for the hash
      const independent = createHash("sha256").update("\uFEFF" + text, "utf8").digest("hex")
      expect(progress.job.sha256).toBe(independent)
    },
    300_000
  )
})
