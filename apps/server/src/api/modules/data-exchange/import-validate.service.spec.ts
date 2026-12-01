import { describe, expect, it } from "vitest"
import type { ImportJob, ImportRow } from "@avuny/db"
import { createDataExchangeService } from "./data-exchange.service.js"
import type { DataExchangeRepository, RowValidation } from "./data-exchange.types.js"

const ORG = "11111111-1111-4111-8111-111111111111"
const ME = "22222222-2222-4222-8222-222222222222"
const JOB = "33333333-3333-4333-8333-333333333333"

const mapping = {
  version: 1,
  entity: "unit",
  source: {},
  format: {},
  rules: ["name", "symbol", "type"].map((t) => ({ target: t, from: { column: t }, steps: [], onEmpty: "error" })),
}

function setup(cells: string[][]) {
  let job = {
    id: JOB, orgId: ORG, entity: "unit", status: "MAPPED", mode: "CREATE_ONLY", createdBy: ME,
    mapping, mappingVersion: 1, validatedMappingVersion: 0, parseSettings: { headers: ["name", "symbol", "type"] },
    options: {}, lockKey: "unit", errorCount: 0, totalRows: cells.length, sourceSystem: "generic", errorPolicy: "SKIP_INVALID",
    validRows: 0, invalidRows: 0, createdCount: 0, updatedCount: 0, unchangedCount: 0, skippedCount: 0, failedCount: 0, warningCount: 0,
    createdAt: new Date(), updatedAt: new Date(), lastAdvanceAt: null, startedAt: null, finishedAt: null, expiresAt: null,
  } as unknown as ImportJob
  const rows = cells.map((c, i) => ({ id: `r${i + 1}`, rowNo: i + 1, source: { cells: c }, action: null, match: null }) as unknown as ImportRow)
  const saved = new Map<string, RowValidation>()
  const repository = {
    findJob: async () => job,
    transition: async (_o: string, _j: string, from: string[], to: string, patch?: object) => {
      if (!from.includes(job.status)) return { ok: false, reason: "invalid_state" }
      job = { ...job, ...patch, status: to } as ImportJob
      return { ok: true, job }
    },
    listRowsAfter: async (_o: string, _j: string, after: number, limit: number) => rows.filter((r) => r.rowNo > after).slice(0, limit),
    listAcceptedKeysBefore: async (_o: string, _j: string, rowNo: number) =>
      [...saved.values()].filter((v) => v.action !== "REJECT" && Number(v.id.slice(1)) < rowNo).map((v) => v.key),
    saveValidation: async (_o: string, _j: string, rs: RowValidation[]) => rs.forEach((r) => saved.set(r.id, r)),
    countByAction: async () => {
      const out: Record<string, number> = {}
      for (const v of saved.values()) out[v.action] = (out[v.action] ?? 0) + 1
      return out
    },
  } as unknown as DataExchangeRepository
  const service = createDataExchangeService({
    repository,
    permissions: { check: async (_a, key) => key === "import:unit" },
    entities: [{ key: "unit", label: { en: "Units", ar: "الوحدات" } }],
    existingKeys: async () => new Set(["l|litre"]),
  })
  return { service, saved, getJob: () => job }
}

describe("validateImport", () => {
  it("validates rows, flags duplicates and moves the job to READY", async () => {
    const { service, saved, getJob } = setup([
      ["Kilogram", "kg", "weight"],
      ["Kilogram", "kg", "weight"],
      ["Litre", "L", "volume"],
      ["Bad", "b", "nope"],
    ])
    const r = await service.validateImport(ME, ORG, JOB)
    expect(r).toMatchObject({ success: true, data: { cursor: null } })
    expect(saved.get("r1")?.action).toBe("CREATE")
    expect(saved.get("r2")?.issues[0]?.code).toBe("IMPORT_DUPLICATE_IN_FILE")
    expect(saved.get("r3")?.issues[0]?.code).toBe("IMPORT_DUPLICATE_EXISTING")
    expect(saved.get("r4")?.issues[0]?.code).toBe("IMPORT_FIELD_INVALID")
    expect(getJob()).toMatchObject({ status: "READY", validRows: 1, invalidRows: 3, validatedMappingVersion: 1 })
  })

  it("refuses a job that is not mapped", async () => {
    const { service, getJob } = setup([])
    getJob().status = "UPLOADED"
    expect(await service.validateImport(ME, ORG, JOB)).toMatchObject({ success: false, error: "IMPORT_INVALID_STATE" })
  })
})
