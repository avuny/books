import { describe, expect, it } from "vitest"
import type { ImportJob } from "@avuny/db"
import { createDataExchangeService } from "./data-exchange.service.js"
import type { DataExchangeRepository } from "./data-exchange.types.js"

const ORG = "11111111-1111-4111-8111-111111111111"
const ME = "22222222-2222-4222-8222-222222222222"
const OTHER = "33333333-3333-4333-8333-333333333333"

const job = (over: Partial<ImportJob>): ImportJob =>
  ({
    id: "44444444-4444-4444-8444-444444444444",
    orgId: ORG,
    entity: "item",
    status: "UPLOADED",
    mode: "CREATE_ONLY",
    errorPolicy: "SKIP_INVALID",
    createdBy: OTHER,
    sourceSystem: "generic",
    fileName: null,
    fileSize: null,
    mappingVersion: 0,
    validatedMappingVersion: 0,
    lastErrorCode: null,
    lastAdvanceAt: null,
    startedAt: null,
    finishedAt: null,
    expiresAt: null,
    createdAt: new Date("2026-01-01T00:00:00Z"),
    updatedAt: new Date("2026-01-01T00:00:00Z"),
    totalRows: 0, validRows: 0, invalidRows: 0, createdCount: 0, updatedCount: 0,
    unchangedCount: 0, skippedCount: 0, failedCount: 0, warningCount: 0,
    ...over,
  }) as ImportJob

function setup(held: string[], jobs: ImportJob[]) {
  const seen: { visibility?: unknown } = {}
  const repository = {
    findJob: async (orgId: string, id: string) => jobs.find((j) => j.orgId === orgId && j.id === id) ?? null,
    listJobs: async (_o: string, visibility: unknown) => {
      seen.visibility = visibility
      return { rows: jobs, total: jobs.length }
    },
  } as unknown as DataExchangeRepository
  const service = createDataExchangeService({
    repository,
    permissions: { check: async (_a, key) => held.includes(key) },
    entities: [{ key: "item", label: { en: "Items", ar: "الأصناف" } }],
  })
  return { service, seen }
}

describe("data-exchange service", () => {
  it("refuses everything without any import or export key", async () => {
    const { service } = setup([], [job({})])
    for (const r of [
      await service.listEntities(ME, ORG),
      await service.getJob(ME, ORG, job({}).id),
      await service.listJobs(ME, ORG, { page: 1, pageSize: 20 }),
    ]) {
      expect(r).toMatchObject({ success: false, error: "DATA_EXCHANGE_FORBIDDEN" })
    }
  })

  it("lists only entities the caller holds a key for", async () => {
    const { service } = setup(["export:item"], [])
    const r = await service.listEntities(ME, ORG)
    expect(r).toMatchObject({ success: true, data: { items: [{ key: "item", canImport: false, canExport: true }] } })
    const none = setup(["import:vendor"], [])
    expect(await none.service.listEntities(ME, ORG)).toMatchObject({ success: true, data: { items: [] } })
  })

  it("shows a job to its creator, or to a holder of the entity key, else not found", async () => {
    const j = job({ createdBy: OTHER, entity: "item" })
    expect(await setup(["import:vendor"], [j]).service.getJob(ME, ORG, j.id)).toMatchObject({
      success: false,
      error: "DATA_EXCHANGE_JOB_NOT_FOUND",
    })
    expect(await setup(["import:item"], [j]).service.getJob(ME, ORG, j.id)).toMatchObject({ success: true })
    expect(await setup(["import:vendor"], [job({ createdBy: ME })]).service.getJob(ME, ORG, j.id)).toMatchObject({
      success: true,
    })
    expect(await setup(["import:item"], [j]).service.getJob(ME, "99999999-9999-4999-8999-999999999999", j.id)).toMatchObject({
      success: false,
      error: "DATA_EXCHANGE_JOB_NOT_FOUND",
    })
  })

  it("passes the entities the caller may import as list visibility", async () => {
    const { service, seen } = setup(["import:item", "export:vendor", "import:item-category"], [])
    await service.listJobs(ME, ORG, { page: 1, pageSize: 20 })
    expect(seen.visibility).toEqual({ actorId: ME, entities: expect.arrayContaining(["item", "item_category"]) })
    expect((seen.visibility as { entities: string[] }).entities).not.toContain("vendor")
  })

  it("marks a processing job stalled after 5 minutes without an advance", async () => {
    const j = job({ createdBy: ME, status: "PROCESSING", lastAdvanceAt: new Date(Date.now() - 6 * 60_000) })
    const r = await setup(["import:item"], [j]).service.getJob(ME, ORG, j.id)
    expect(r).toMatchObject({ success: true, data: { stalled: true } })
  })
})

describe("openPackage", () => {
  const pkg = async () => {
    const { buildMigrationPackage } = await import("./migration-package.js")
    const r = buildMigrationPackage("MASTER_DATA", [
      { entity: "unit", csv: Buffer.from("code\nEA\n"), rowCount: 1 },
      { entity: "item", csv: Buffer.from("sku\nA\n"), rowCount: 1 },
    ])
    if (!r.ok) throw new Error("setup")
    return new Uint8Array(r.zip)
  }
  it("refuses a caller without any import key", async () => {
    const { service } = setup(["export:item"], [])
    expect(await service.openPackage(ME, ORG, await pkg())).toMatchObject({ success: false, error: "DATA_EXCHANGE_FORBIDDEN" })
  })
  it("returns CSV only for entities the caller may import", async () => {
    const { service } = setup(["import:item"], [])
    const r = await service.openPackage(ME, ORG, await pkg())
    expect(r.success).toBe(true)
    if (!r.success) return
    expect(r.data.entities.map((x) => [x.entity, x.allowed, x.csv])).toEqual([
      ["unit", false, null],
      ["item", true, "sku\nA\n"],
    ])
  })
  it("rejects missing, empty, oversize and garbage uploads", async () => {
    const { service } = setup(["import:item"], [])
    expect(await service.openPackage(ME, ORG, null)).toMatchObject({ success: false, error: "IMPORT_FILE_TOO_LARGE" })
    expect(await service.openPackage(ME, ORG, new Uint8Array())).toMatchObject({ success: false, error: "IMPORT_FILE_EMPTY" })
    expect(await service.openPackage(ME, ORG, new Uint8Array([1, 2, 3]))).toMatchObject({ success: false, error: "IMPORT_FILE_UNREADABLE" })
  })
})

describe("suggestMapping with a source system", () => {
  const targets = [{ key: "code", label: { en: "Code", ar: "الرمز" }, type: "text", importable: true, required: false }]
  const mk = (sourceSystem: string) => {
    const j = job({ entity: "accounting", status: "ANALYZED", createdBy: ME, sourceSystem, parseSettings: { headers: ["Account Number"] } } as Partial<ImportJob>)
    const repository = { findJob: async () => j } as unknown as DataExchangeRepository
    return createDataExchangeService({
      repository,
      permissions: { check: async () => true },
      entities: [{ key: "accounting", label: { en: "Accounting", ar: "x" } }],
      targets: () => targets as never,
    })
  }
  it("uses the vendor header only when the job came from that vendor", async () => {
    const qb = await mk("quickbooks").suggestMapping(ME, ORG, "x")
    const generic = await mk("generic").suggestMapping(ME, ORG, "x")
    expect(qb).toMatchObject({ success: true, data: { rules: [{ target: "code", confidence: 95 }] } })
    expect(generic).toMatchObject({ success: true, data: { unmatchedHeaders: ["Account Number"] } })
  })
})

describe("getDiagnostics", () => {
  const mk = (held: string[]) => {
    const repository = {
      countJobsByStatus: async () => ({ READY: 2, PROCESSING: 1 }),
      countStalledJobs: async () => 1,
    } as unknown as DataExchangeRepository
    return createDataExchangeService({
      repository,
      exportRepository: { countJobsByStatus: async () => ({ READY: 4 }) } as never,
      permissions: { check: async (_a, key) => held.includes(key) },
      entities: [{ key: "item", label: { en: "Items", ar: "الأصناف" } }],
    })
  }
  it("refuses a caller with no import or export key", async () => {
    expect(await mk([]).getDiagnostics(ME, ORG)).toMatchObject({ success: false, error: "DATA_EXCHANGE_FORBIDDEN" })
  })
  it("shows import numbers only with an import key and export numbers only with an export key", async () => {
    const imp = await mk(["import:item"]).getDiagnostics(ME, ORG)
    expect(imp).toMatchObject({ success: true, data: { imports: { byStatus: { READY: 2, PROCESSING: 1 }, stalled: 1 }, exports: null } })
    const exp = await mk(["export:item"]).getDiagnostics(ME, ORG)
    expect(exp).toMatchObject({ success: true, data: { imports: null, exports: { byStatus: { READY: 4 } } } })
  })
  it("returns the limits in force", async () => {
    const r = await mk(["import:item"]).getDiagnostics(ME, ORG)
    expect(r).toMatchObject({ success: true, data: { limits: { stalledAfterMinutes: 5, importRetentionDays: 7 } } })
  })
})
