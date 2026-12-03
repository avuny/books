import { describe, expect, it } from "vitest"
import type { ImportJob } from "@avuny/db"
import { createDataExchangeService, sanitizeFileName } from "./data-exchange.service.js"
import type { DataExchangeRepository } from "./data-exchange.types.js"
import { IMPORT_UPDATE_ENTITIES } from "@avuny/contracts"
import { UPDATABLE } from "./update-fields.js"

const ORG = "11111111-1111-4111-8111-111111111111"
const ME = "22222222-2222-4222-8222-222222222222"
const SHA = "a".repeat(64)

function setup(held: string[], openJobs = 0) {
  const jobs = new Map<string, ImportJob>()
  const rows = new Map<number, string[]>()
  let seq = 0
  const repository = {
    countOpenJobs: async () => openJobs,
    findJobByIdempotencyKey: async (_o: string, k: string) =>
      [...jobs.values()].find((j) => j.idempotencyKey === k) ?? null,
    insertJob: async (v: Partial<ImportJob>) => {
      const j = {
        id: `00000000-0000-4000-8000-00000000000${++seq}`,
        status: "UPLOADED",
        mode: "CREATE_ONLY",
        errorPolicy: "SKIP_INVALID",
        mappingVersion: 0,
        validatedMappingVersion: 0,
        totalRows: 0, validRows: 0, invalidRows: 0, createdCount: 0, updatedCount: 0,
        unchangedCount: 0, skippedCount: 0, failedCount: 0, warningCount: 0,
        createdAt: new Date(), updatedAt: new Date(),
        lastAdvanceAt: null, startedAt: null, finishedAt: null, lastErrorCode: null,
        ...v,
      } as ImportJob
      jobs.set(j.id, j)
      return j
    },
    findJob: async (_o: string, id: string) => jobs.get(id) ?? null,
    patchJob: async (_o: string, id: string, p: Partial<ImportJob>) => {
      const j = { ...jobs.get(id)!, ...p } as ImportJob
      jobs.set(id, j)
      return j
    },
    insertRows: async (list: { rowNo: number; source: { cells: string[] } }[]) => {
      let n = 0
      for (const r of list) if (!rows.has(r.rowNo)) (rows.set(r.rowNo, r.source.cells), n++)
      return n
    },
    countRows: async () => rows.size,
    listStagedRows: async () => [...rows.entries()].sort((a, b) => a[0] - b[0]).map(([, cells]) => ({ source: { cells } })),
    transition: async (_o: string, id: string, from: string[], to: string, patch: Partial<ImportJob>) => {
      const j = jobs.get(id)!
      if (!from.includes(j.status)) return { ok: false, reason: "invalid_state" }
      const n = { ...j, ...patch, status: to } as ImportJob
      jobs.set(id, n)
      return { ok: true, job: n }
    },
  } as unknown as DataExchangeRepository
  const service = createDataExchangeService({
    repository,
    permissions: { check: async (_a, key) => held.includes(key) },
    entities: [
      { key: "item", label: { en: "Items", ar: "الأصناف" } },
      { key: "journal_entry", label: { en: "Journal entries", ar: "القيود" } },
    ],
    targets: () => [
      { key: "name", label: { en: "Name", ar: "الاسم" }, required: true, importable: true, type: "text" },
      { key: "sku", label: { en: "SKU", ar: "رمز" }, required: false, importable: true, type: "text" },
      { key: "status", label: { en: "Status", ar: "الحالة" }, required: false, importable: false, type: "enum" },
    ],
  })
  return { service, rows }
}

const body = {
  entity: "item",
  fileName: "items.csv",
  fileSize: 100,
  fileSha256: SHA,
  parseSettings: { format: "csv" as const, encoding: "utf-8", delimiter: ",", quote: '"', headerRow: 1 },
  sourceSystem: "generic" as const,
  mode: "CREATE_ONLY" as const,
}
const KEYS = ["import:item", "create:item"]

describe("import upload", () => {
  it("creates a job only with import and create keys", async () => {
    expect((await setup(["import:item"]).service.createJob(ME, ORG, body)).success).toBe(false)
    expect((await setup(["create:item"]).service.createJob(ME, ORG, body)).success).toBe(false)
    expect((await setup(KEYS).service.createJob(ME, ORG, body)).success).toBe(true)
  })

  it("stores the chosen mode and defaults to create only", async () => {
    const keys = [...KEYS, "update:item"]
    const a = (await setup(keys).service.createJob(ME, ORG, body)) as any
    expect(a.data.mode).toBe("CREATE_ONLY")
    for (const mode of ["UPDATE_ONLY", "UPSERT"] as const) {
      const r = (await setup(keys).service.createJob(ME, ORG, { ...body, mode })) as any
      expect(r.data.mode).toBe(mode)
    }
  })

  it("needs the update key to change existing records", async () => {
    for (const mode of ["UPDATE_ONLY", "UPSERT"] as const) {
      expect(await setup(KEYS).service.createJob(ME, ORG, { ...body, mode })).toMatchObject({ success: false, error: "DATA_EXCHANGE_FORBIDDEN" })
    }
    expect((await setup(KEYS).service.createJob(ME, ORG, body)).success).toBe(true)
  })

  it("refuses update modes for types that have no update writer", async () => {
    const keys = ["import:accounting", "create:accounting", "update:accounting"]
    const r = await setup(keys).service.createJob(ME, ORG, { ...body, entity: "journal_entry", mode: "UPDATE_ONLY" })
    expect(r).toMatchObject({ success: false, error: "IMPORT_MODE_UNSUPPORTED" })
  })

  it("keeps the update entity list in step with the writers", () => {
    expect([...IMPORT_UPDATE_ENTITIES].sort()).toEqual(Object.keys(UPDATABLE).sort())
  })

  it("refuses an entity without a descriptor", async () => {
    const r = await setup(KEYS).service.createJob(ME, ORG, { ...body, entity: "vendor" })
    expect(r).toMatchObject({ success: false, error: "IMPORT_ENTITY_UNSUPPORTED" })
  })

  it("limits open jobs", async () => {
    const r = await setup(KEYS, 3).service.createJob(ME, ORG, body)
    expect(r).toMatchObject({ success: false, error: "IMPORT_TOO_MANY_OPEN_JOBS" })
  })

  it("returns the same job for the same idempotency key", async () => {
    const { service } = setup(KEYS)
    const a = await service.createJob(ME, ORG, body, "key-12345678")
    const b = await service.createJob(ME, ORG, body, "key-12345678")
    expect((a as any).data.id).toBe((b as any).data.id)
  })

  it("stages pages idempotently and moves to ANALYZED on done", async () => {
    const { service } = setup(KEYS)
    const id = ((await service.createJob(ME, ORG, body)) as any).data.id as string
    const p1 = { headers: ["name", "qty"], rows: [["Pen", "1"], ["Ink", "2"]], startRowNo: 1, done: false }
    expect(await service.appendRows(ME, ORG, id, p1)).toMatchObject({ success: true, data: { received: 2, total: 2, status: "UPLOADED" } })
    expect(await service.appendRows(ME, ORG, id, p1)).toMatchObject({ success: true, data: { received: 0, total: 2 } })
    const last = await service.appendRows(ME, ORG, id, { rows: [["Cap", "3"]], startRowNo: 3, done: true })
    expect(last).toMatchObject({ success: true, data: { total: 3, status: "ANALYZED" } })
    expect(await service.appendRows(ME, ORG, id, { rows: [["x", "1"]], startRowNo: 4, done: false })).toMatchObject({
      success: false,
      error: "IMPORT_INVALID_STATE",
    })
    const an = await service.getAnalysis(ME, ORG, id)
    expect(an).toMatchObject({ success: true, data: { totalRows: 3 } })
  })

  it("rejects over the row cap, empty files and a missing header", async () => {
    const { service } = setup(KEYS)
    const id = ((await service.createJob(ME, ORG, body)) as any).data.id as string
    expect(await service.appendRows(ME, ORG, id, { rows: [["a"]], startRowNo: 5_001, done: false })).toMatchObject({
      error: "IMPORT_FILE_TOO_LARGE",
    })
    expect(await service.appendRows(ME, ORG, id, { headers: ["a"], rows: [], startRowNo: 1, done: true })).toMatchObject({
      error: "IMPORT_FILE_EMPTY",
    })
    const { service: s2 } = setup(KEYS)
    const id2 = ((await s2.createJob(ME, ORG, body)) as any).data.id as string
    expect(await s2.appendRows(ME, ORG, id2, { rows: [["a"]], startRowNo: 1, done: true })).toMatchObject({
      error: "IMPORT_FILE_UNREADABLE",
    })
  })

  it("sanitizes file names", () => {
    expect(sanitizeFileName("..\\a/b\u0000c.csv")).toBe(".._a_b_c.csv")
    expect(sanitizeFileName("x".repeat(300)).length).toBe(120)
  })
})

describe("mapping", () => {
  const analyzed = async (service: ReturnType<typeof setup>["service"]) => {
    const id = ((await service.createJob(ME, ORG, body)) as any).data.id as string
    await service.appendRows(ME, ORG, id, { headers: ["Name", "SKU", "Notes"], rows: [["Pen", "A1", "x"]], startRowNo: 1, done: true })
    return id
  }
  const def = (rules: unknown[], extra: Record<string, unknown> = {}) =>
    ({ version: 0, entity: "item", source: { system: "generic" }, format: { dateFormats: {}, decimalSeparator: ".", thousands: ",", trim: true }, rules, valueMaps: {}, defaults: {}, ...extra }) as never

  it("suggests columns and lists what is left", async () => {
    const { service } = setup(KEYS)
    const id = await analyzed(service)
    const r = await service.suggestMapping(ME, ORG, id)
    expect(r).toMatchObject({ success: true, data: { unmatchedHeaders: ["Notes"], missingRequired: [] } })
    expect((r as any).data.rules.map((x: any) => x.target)).toEqual(["name", "sku"])
  })

  it("saves a valid mapping: version 1, status MAPPED", async () => {
    const { service } = setup(KEYS)
    const id = await analyzed(service)
    const r = await service.saveMapping(ME, ORG, id, def([{ target: "name", from: { column: "Name" }, steps: [], onEmpty: "ignore" }]))
    expect(r).toMatchObject({ success: true, data: { saved: true, job: { status: "MAPPED", mappingVersion: 1 } } })
    const again = await service.saveMapping(ME, ORG, id, def([{ target: "name", from: { column: "Name" }, steps: [], onEmpty: "ignore" }]))
    expect(again).toMatchObject({ data: { job: { mappingVersion: 2 } } })
  })

  it("returns issues and stores nothing for a bad mapping", async () => {
    const { service } = setup(KEYS)
    const id = await analyzed(service)
    const r = await service.saveMapping(ME, ORG, id, def([{ target: "status", from: { column: "Nope" }, steps: [], onEmpty: "ignore" }]))
    expect(r).toMatchObject({ success: true, data: { saved: false, job: { status: "ANALYZED", mappingVersion: 0 } } })
    expect((r as any).data.issues.map((i: any) => i.code)).toEqual(
      expect.arrayContaining(["IMPORT_MAP_TARGET_PROTECTED", "IMPORT_MAP_REQUIRED_MISSING", "IMPORT_MAP_COLUMN_UNKNOWN"])
    )
  })

  it("needs the import key, an analyzed job and the job's entity", async () => {
    const { service } = setup(KEYS)
    const id = ((await service.createJob(ME, ORG, body)) as any).data.id as string
    expect(await service.saveMapping(ME, ORG, id, def([]))).toMatchObject({ error: "IMPORT_INVALID_STATE" })
    const id2 = await analyzed(service)
    expect(await service.saveMapping(ME, ORG, id2, def([], { entity: "vendor" }))).toMatchObject({ error: "IMPORT_INVALID_STATE" })
    const none = setup(["create:item"]).service
    expect((await none.suggestMapping(ME, ORG, id2)).success).toBe(false)
  })
})
