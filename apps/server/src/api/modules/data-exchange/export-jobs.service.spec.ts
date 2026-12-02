import { createHash } from "node:crypto"
import { describe, expect, it } from "vitest"
import type { TargetField } from "@avuny/contracts"
import type { ExportJob, NewExportJob } from "@avuny/db"
import { createDataExchangeService } from "./data-exchange.service.js"
import type { DataExchangeRepository } from "./data-exchange.types.js"
import type { ExportReader } from "./export-read.js"
import type { ExportRepository } from "./export.repository.js"

const ORG = "11111111-1111-4111-8111-111111111111"
const ME = "22222222-2222-4222-8222-222222222222"
const OTHER = "33333333-3333-4333-8333-333333333333"

const targets: TargetField[] = [
  { key: "name", label: { en: "Name", ar: "الاسم" }, required: true, importable: true, type: "text" },
  { key: "days", label: { en: "Days", ar: "الأيام" }, required: false, importable: true, type: "integer" },
]

function fakeRepo(opts: { external?: boolean; maxChunks?: number } = {}) {
  const jobs = new Map<string, ExportJob>()
  const chunks = new Map<string, Buffer>()
  let seq = 0
  const repo: ExportRepository = {
    ...opts,
    insertJob: async (v: NewExportJob) => {
      const j = {
        id: `job${++seq}`, rowCount: 0, chunkCount: 0, status: "QUEUED", lastKey: null, fileName: null, fileSize: null, sha256: null,
        errorCode: null, startedAt: null, finishedAt: null, expiresAt: null, warnings: [], createdAt: new Date(), updatedAt: new Date(),
        profileKey: null, profileVersion: null, templateId: null, ...v,
      } as unknown as ExportJob
      jobs.set(j.id, j)
      return j
    },
    findJob: async (o, id) => (jobs.get(id)?.orgId === o ? jobs.get(id)! : null),
    listJobs: async () => ({ rows: [...jobs.values()], total: jobs.size }),
    countActiveJobs: async () => [...jobs.values()].filter((j) => j.status === "QUEUED" || j.status === "GENERATING").length,
    transition: async (_o, id, from, to, patch) => {
      const j = jobs.get(id)
      if (!j || !from.includes(j.status)) return null
      const n = { ...j, ...patch, status: to } as ExportJob
      jobs.set(id, n)
      return n
    },
    patchJob: async (_o, id, patch) => {
      const n = { ...jobs.get(id)!, ...patch } as ExportJob
      jobs.set(id, n)
      return n
    },
    appendChunk: async (_o, id, n, bytes) => {
      if (!chunks.has(`${id}:${n}`)) chunks.set(`${id}:${n}`, bytes)
    },
    readChunk: async (_o, id, n) => chunks.get(`${id}:${n}`) ?? null,
    deleteChunksOfExpiredJobs: async () => 0,
    countJobsByStatus: async () => ({}),
  }
  return { repo, jobs }
}

function setup(total: number, at = new Date("2026-11-29T09:05:00Z"), opts: { external?: boolean; maxChunks?: number } = {}) {
  const all = Array.from({ length: total }, (_, i) => ({ id: String(i + 1).padStart(7, "0"), name: i === 0 ? "=cmd" : `row ${i}`, days: i }))
  const exportRows: ExportReader = async (_e, org, o) => {
    expect(org).toBe(ORG)
    return all.filter((r) => !o.afterId || r.id > o.afterId).slice(0, o.limit)
  }
  const { repo, jobs } = fakeRepo(opts)
  let clock = at
  const service = createDataExchangeService({
    repository: {} as DataExchangeRepository,
    permissions: { check: async (a, key) => a.userId === ME && key === "export:payment-term" },
    entities: [{ key: "payment_term", label: { en: "Payment terms", ar: "شروط الدفع" } }],
    targets: () => targets,
    exportRows,
    exportRepository: repo,
    now: () => clock,
  })
  return { service, jobs, setClock: (d: Date) => (clock = d) }
}

const body = (over: object = {}) => ({
  entity: "payment_term", format: "csv" as const, fields: [], includeInactive: false,
  csv: { delimiter: "comma" as const, bom: false, lineEnding: "lf" as const, quoteAll: false }, ...over,
})

async function run(service: ReturnType<typeof setup>["service"], b = body()) {
  const created = (await service.createExport(ME, ORG, b)) as { data: { id: string } }
  let last: { data: { job: { status: string }; done: boolean } } | undefined
  let calls = 0
  do {
    last = (await service.advanceExport(ME, ORG, created.data.id)) as unknown as typeof last
    calls++
  } while (!last!.data.done)
  return { id: created.data.id, calls, last: last! }
}

async function download(service: ReturnType<typeof setup>["service"], id: string) {
  const r = (await service.prepareDownload(ME, ORG, id)) as { data: { chunkCount: number; readChunk: (n: number) => Promise<Buffer | null>; fileName: string } }
  const parts: Buffer[] = []
  for (let n = 0; n < r.data.chunkCount; n++) parts.push((await r.data.readChunk(n))!)
  return { bytes: Buffer.concat(parts), fileName: r.data.fileName }
}

describe("export jobs in an object store (S3)", () => {
  it("sums the size while writing, skips the read-back hash, and the file is still complete", async () => {
    const { service, jobs } = setup(5_000, undefined, { external: true, maxChunks: 40 })
    const { id, last } = await run(service)
    expect(last.data.job.status).toBe("READY")
    const { bytes } = await download(service, id)
    const job = jobs.get(id)!
    expect(job.fileSize).toBe(bytes.length)
    expect(job.sha256).toBeNull()
    expect(bytes.toString("utf8").split("\n")).toHaveLength(5_002)
  })
  it("fails the export when it needs more chunks than the object store allows in one download", async () => {
    const { service, jobs } = setup(5_000, undefined, { external: true, maxChunks: 2 })
    const { id, last } = await run(service)
    expect(last.data.job.status).toBe("FAILED")
    expect(jobs.get(id)!.errorCode).toBe("EXPORT_TOO_LARGE")
  })
})

describe("export jobs", () => {
  it("exports 5,000 rows in steps, with the header once and a matching checksum (AC29 at 5,000)", async () => {
    const { service, jobs } = setup(5_000)
    const { id, calls, last } = await run(service)
    expect(calls).toBe(3)
    expect(last.data.job.status).toBe("READY")
    const { bytes, fileName } = await download(service, id)
    const text = bytes.toString("utf8")
    const lines = text.split("\n")
    expect(lines[0]).toBe("name,days")
    expect(lines[1]).toBe("'=cmd,0")
    expect(lines.filter((l) => l === "name,days")).toHaveLength(1)
    expect(lines).toHaveLength(5_002) // header + rows + trailing newline
    const job = jobs.get(id)!
    expect(job.rowCount).toBe(5_000)
    expect(job.sha256).toBe(createHash("sha256").update(bytes).digest("hex"))
    expect(job.fileSize).toBe(bytes.length)
    expect(fileName).toBe("payment_term-20261129-0905.csv")
  })

  it("writes NDJSON for the JSON format and an empty file for no rows", async () => {
    const a = setup(3)
    const r = await run(a.service, body({ format: "json" }))
    const { bytes, fileName } = await download(a.service, r.id)
    expect(bytes.toString().trim().split("\n").map((l) => JSON.parse(l).days)).toEqual([0, 1, 2])
    expect(fileName.endsWith(".ndjson")).toBe(true)
    const e = setup(0)
    const r0 = await run(e.service, body({ format: "json" }))
    expect((await download(e.service, r0.id)).bytes.length).toBe(0)
  })

  it("refuses a download that is not ready, expired, or not visible (AC24)", async () => {
    const { service, setClock } = setup(2)
    const created = (await service.createExport(ME, ORG, body())) as { data: { id: string } }
    expect(await service.prepareDownload(ME, ORG, created.data.id)).toMatchObject({ error: "EXPORT_NOT_READY" })
    await service.advanceExport(ME, ORG, created.data.id)
    expect(await service.prepareDownload(ME, ORG, created.data.id)).toMatchObject({ success: true })
    expect(await service.prepareDownload(OTHER, ORG, created.data.id)).toMatchObject({ error: "DATA_EXCHANGE_JOB_NOT_FOUND" })
    expect(await service.prepareDownload(ME, "99999999-9999-4999-8999-999999999999", created.data.id)).toMatchObject({ error: "DATA_EXCHANGE_JOB_NOT_FOUND" })
    setClock(new Date("2026-11-30T09:06:00Z"))
    expect(await service.prepareDownload(ME, ORG, created.data.id)).toMatchObject({ error: "EXPORT_EXPIRED" })
    expect(await service.prepareDownload(ME, ORG, created.data.id)).toMatchObject({ error: "EXPORT_EXPIRED" })
  })

  it("limits active jobs, validates fields, and cancels", async () => {
    const { service } = setup(1)
    expect(await service.createExport(ME, ORG, body({ fields: ["nope"] }))).toMatchObject({ error: "EXPORT_FIELD_FORBIDDEN" })
    expect(await service.createExport(OTHER, ORG, body())).toMatchObject({ error: "DATA_EXCHANGE_FORBIDDEN" })
    const a = (await service.createExport(ME, ORG, body())) as { data: { id: string } }
    await service.createExport(ME, ORG, body())
    expect(await service.createExport(ME, ORG, body())).toMatchObject({ error: "EXPORT_TOO_MANY_JOBS" })
    expect(await service.cancelExport(ME, ORG, a.data.id)).toMatchObject({ success: true, data: { status: "CANCELLED" } })
    expect(await service.advanceExport(ME, ORG, a.data.id)).toMatchObject({ error: "EXPORT_INVALID_STATE" })
  })

  it("lets only the creator advance a job", async () => {
    const { service } = setup(1)
    const a = (await service.createExport(ME, ORG, body())) as { data: { id: string } }
    expect(await service.advanceExport(OTHER, ORG, a.data.id)).toMatchObject({ error: "DATA_EXCHANGE_JOB_NOT_FOUND" })
  })
})
