import { describe, expect, it } from "vitest"
import type { ImportJob, ImportRow } from "@avuny/db"
import { createDataExchangeService } from "./data-exchange.service.js"
import type { DataExchangeRepository, RowExecution } from "./data-exchange.types.js"

const ORG = "11111111-1111-4111-8111-111111111111"
const ME = "22222222-2222-4222-8222-222222222222"
const JOB = "33333333-3333-4333-8333-333333333333"

function setup(over: Partial<ImportJob>, inputs: Record<string, unknown>[], failOn = -1) {
  let job = {
    id: JOB, orgId: ORG, entity: "unit", status: "READY", mode: "CREATE_ONLY", createdBy: ME, errorPolicy: "SKIP_INVALID",
    mappingVersion: 2, validatedMappingVersion: 2, invalidRows: 0, failedCount: 0, createdCount: 0, updatedCount: 0,
    parseSettings: {}, options: {}, lockKey: "unit", errorCount: 0, totalRows: inputs.length, sourceSystem: "generic",
    validRows: inputs.length, unchangedCount: 0, skippedCount: 0, warningCount: 0,
    createdAt: new Date(), updatedAt: new Date(), lastAdvanceAt: null, startedAt: null, finishedAt: null, expiresAt: null,
    ...over,
  } as unknown as ImportJob
  const pending = inputs.map((input, i) => ({ id: `r${i}`, rowNo: i + 1, input, action: "CREATE", status: "PENDING" }) as unknown as ImportRow)
  const saved: RowExecution[] = []
  const repository = {
    findJob: async () => job,
    transition: async (_o: string, _j: string, from: string[], to: string, patch?: object) => {
      if (!from.includes(job.status)) return { ok: false, reason: "invalid_state" }
      job = { ...job, ...patch, status: to } as ImportJob
      return { ok: true, job }
    },
    claimRows: async (_o: string, _j: string, limit: number) => pending.filter((r) => r.status === "PENDING").slice(0, limit).map((r) => ((r.status = "CLAIMED" as never), r)),
    saveExecution: async (_o: string, _j: string, rs: RowExecution[]) => {
      saved.push(...rs)
      job = { ...job, createdCount: job.createdCount + rs.filter((r) => r.ok).length, failedCount: job.failedCount + rs.filter((r) => !r.ok).length } as ImportJob
    },
    countByAction: async () => ({ CREATE: 2, REJECT: 1 }),
    previewData: async () => ({ issueCounts: { IMPORT_FIELD_INVALID: 1 }, samples: [{ rowNo: 1, action: "CREATE", input: { a: 1 }, issues: [] }] }),
    listRejectedRows: async () => [{ source: { cells: ["=bad", "x"] }, issues: [{ field: "a", code: "IMPORT_FIELD_INVALID" }] }],
    remainingRows: async () => pending.filter((r) => r.status === "PENDING").length,
  } as unknown as DataExchangeRepository
  let n = 0
  const service = createDataExchangeService({
    repository,
    permissions: { check: async (_a, key) => key === "import:unit" },
    entities: [{ key: "unit", label: { en: "Units", ar: "الوحدات" } }],
    writers: { unit: async () => (n++ === failOn ? { ok: false, code: "UNIT_DUPLICATE", message: "dup" } : { ok: true, id: `id${n}` }) },
  })
  return { service, saved, getJob: () => job }
}

describe("start, advance and cancel", () => {
  it("refuses to start with stale validation or a wrong state", async () => {
    expect(await setup({ validatedMappingVersion: 1 }, []).service.startImport(ME, ORG, JOB)).toMatchObject({ error: "IMPORT_VALIDATION_STALE" })
    expect(await setup({ status: "MAPPED" }, []).service.startImport(ME, ORG, JOB)).toMatchObject({ error: "IMPORT_INVALID_STATE" })
    expect(await setup({ errorPolicy: "STOP_ON_ERROR", invalidRows: 1 }, []).service.startImport(ME, ORG, JOB)).toMatchObject({ error: "IMPORT_VALIDATION_STALE" })
  })

  it("runs a job to COMPLETED", async () => {
    const { service, saved, getJob } = setup({}, [{ a: 1 }, { a: 2 }])
    expect(await service.startImport(ME, ORG, JOB)).toMatchObject({ success: true })
    const r = await service.advanceImport(ME, ORG, JOB)
    expect(r).toMatchObject({ success: true, data: { processed: 2, remaining: 0 } })
    expect(saved.every((s) => s.ok)).toBe(true)
    expect(getJob()).toMatchObject({ status: "COMPLETED", createdCount: 2 })
  })

  it("isolates a failed row and ends COMPLETED_WITH_ERRORS", async () => {
    const { service, saved, getJob } = setup({}, [{ a: 1 }, { a: 2 }, { a: 3 }], 1)
    await service.startImport(ME, ORG, JOB)
    await service.advanceImport(ME, ORG, JOB)
    expect(saved.map((s) => s.ok)).toEqual([true, false, true])
    expect(saved[1]?.issues[0]?.code).toBe("UNIT_DUPLICATE")
    expect(getJob()).toMatchObject({ status: "COMPLETED_WITH_ERRORS", failedCount: 1 })
  })

  it("does not advance a job that is not processing, and cancels", async () => {
    const { service, getJob } = setup({}, [{ a: 1 }])
    expect(await service.advanceImport(ME, ORG, JOB)).toMatchObject({ error: "IMPORT_INVALID_STATE" })
    expect(await service.cancelImport(ME, ORG, JOB)).toMatchObject({ success: true })
    expect(getJob().status).toBe("CANCELLED")
  })

  it("previews counts, issue codes and samples, and flags stale validation", async () => {
    const fresh = await setup({}, []).service.getPreview(ME, ORG, JOB)
    expect(fresh).toMatchObject({ success: true, data: { actions: { CREATE: 2, REJECT: 1 }, issueCounts: { IMPORT_FIELD_INVALID: 1 }, stale: false } })
    const stale = await setup({ validatedMappingVersion: 1 }, []).service.getPreview(ME, ORG, JOB)
    expect(stale).toMatchObject({ data: { stale: true } })
    expect(await setup({ status: "MAPPED" }, []).service.getPreview(ME, ORG, JOB)).toMatchObject({ error: "IMPORT_INVALID_STATE" })
  })

  it("builds the rejected rows report with the original columns", async () => {
    const s = setup({ parseSettings: { headers: ["a", "b"] } }, [])
    const r = await s.service.getRejectedReport(ME, ORG, JOB)
    expect(r).toMatchObject({ success: true, data: { rowCount: 1 } })
    expect((r as { data: { csv: string } }).data.csv).toContain("'=bad,x,IMPORT_FIELD_INVALID")
  })
})
