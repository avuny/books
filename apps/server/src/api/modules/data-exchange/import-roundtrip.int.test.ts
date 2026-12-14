import { createHash } from "node:crypto"
import { beforeAll, describe, expect, it } from "vitest"
import type {
  AdvanceExportResponse,
  AdvanceImportResponse,
  ExportJobDto,
  ImportJobActionResponse,
  ImportJobDto,
  ImportPreviewResponse,
} from "@avuny/contracts"
import {
  createTestApp,
  createUserWithOrganization,
  expectOk,
  type TestApp,
} from "../../test-support/index.js"

// AC3 / AC9: export the organization's units as CSV, then re-import that same file as a
// new job in UPSERT mode. Every row matches an existing record with no difference, so
// the preview counts every row UNCHANGED (AC9), execution skips the write entirely, and
// the summary agrees: zero created, zero updated (AC3: no new records).
describe("export then re-import is a no-op (integration)", () => {
  let t: TestApp

  beforeAll(async () => {
    t = await createTestApp()
  })

  it("a units export re-imported in upsert mode previews every row unchanged and writes nothing", async () => {
    const { owner, org } = await createUserWithOrganization(t.app)
    const units = [
      { name: "Re Alpha", symbol: "ra1", type: "count" },
      { name: "Re Beta", symbol: "rb2", type: "weight" },
    ]
    for (const u of units) {
      expectOk(
        await owner.api.post(`/api/unit/organizations/${org.id}/units`, { json: u }),
        201
      )
    }

    const ex = `/dataExchange/organizations/${org.id}/data-exchange/exports`
    const created = expectOk(
      await owner.api.post<ExportJobDto>(ex, { json: { entity: "unit", format: "csv" } }),
      201
    )
    let progress: AdvanceExportResponse
    do {
      progress = expectOk(await owner.api.post<AdvanceExportResponse>(`${ex}/${created.id}/advance`, { json: {} }), 200)
    } while (!progress.done)
    const file = await owner.api.get(`${ex}/${created.id}/download`)
    expect(file.status).toBe(200)
    const csv = String((file.body as { message: string }).message).replace(/^﻿/, "").trim()
    const lines = csv.split(/\r?\n/)
    const headers = lines[0]!.split(",")
    const rows = lines.slice(1).map((l) => l.split(","))
    expect(rows.length).toBe(2)

    const base = `/dataExchange/organizations/${org.id}/data-exchange/imports`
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

    const preview = expectOk(await owner.api.get<ImportPreviewResponse>(`${base}/${job.id}/preview`), 200)
    // Every row matched an existing record and nothing changed (AC9).
    expect(preview.actions.UNCHANGED ?? 0).toBe(2)
    expect(preview.actions.CREATE ?? 0).toBe(0)
    expect(preview.actions.UPDATE ?? 0).toBe(0)
    expect(preview.actions.REJECT ?? 0).toBe(0)

    const before = expectOk(
      await owner.api.get<{ items: unknown[] }>(`/api/unit/organizations/${org.id}/units?pageSize=100`),
      200
    ).items.length

    const start = expectOk(await owner.api.post<ImportJobActionResponse>(`${base}/${job.id}/start`, { json: {} }), 200)
    expect(start.job.status).toBe("PROCESSING")
    let step: AdvanceImportResponse
    do {
      step = expectOk(await owner.api.post<AdvanceImportResponse>(`${base}/${job.id}/advance`, { json: {} }), 200)
    } while (step.remaining > 0)
    expect(step.job.status).toBe("COMPLETED")
    // The execution summary agrees with the preview: nothing created, nothing updated.
    expect(step.job.unchangedCount).toBe(2)
    expect(step.job.createdCount).toBe(0)
    expect(step.job.updatedCount).toBe(0)

    // Nothing new was written: the re-import matched every existing unit.
    const after = expectOk(
      await owner.api.get<{ items: unknown[] }>(`/api/unit/organizations/${org.id}/units?pageSize=100`),
      200
    ).items.length
    expect(after).toBe(before)
  })
})
