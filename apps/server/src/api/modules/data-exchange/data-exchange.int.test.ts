import { beforeAll, describe, expect, it } from "vitest"
import { eq } from "drizzle-orm"
import { importRows, paymentTerms } from "@avuny/db"
import type { AdvanceExportResponse, ExportJobDto, ImportJobDto, ImportJobListResponse, ListDataExchangeEntitiesResponse } from "@avuny/contracts"
import { DataExchangeErrorCode } from "@avuny/contracts"
import {
  createTestApp,
  createUserWithOrganization,
  expectFailure,
  expectOk,
  type TestApp,
} from "../../test-support/index.js"
import { createDataExchangeRepository } from "./data-exchange.repository.js"
import { createExportReader } from "./export-read.js"
import { createExportRepository } from "./export.repository.js"

describe("data-exchange foundation (integration)", () => {
  let t: TestApp
  let db: Awaited<typeof import("../../db.js")>["db"]
  let repo: ReturnType<typeof createDataExchangeRepository>

  beforeAll(async () => {
    t = await createTestApp()
    db = (await import("../../db.js")).db
    repo = createDataExchangeRepository({ db })
  })

  const newJob = (orgId: string, createdBy: string, over: Record<string, unknown> = {}) =>
    repo.insertJob({ orgId, createdBy, entity: "item", lockKey: "item", status: "READY", ...over } as never)

  const newRows = async (orgId: string, jobId: string, n: number) =>
    repo.insertRows(
      Array.from({ length: n }, (_, i) => ({ orgId, jobId, rowNo: i + 1, source: { name: `row ${i + 1}` } }))
    )

  it("claims rows in order, and two workers split the work without overlap (SKIP LOCKED)", async () => {
    const { owner, org } = await createUserWithOrganization(t.app)
    const job = await newJob(org.id, owner.id)
    expect(await newRows(org.id, job.id, 10)).toBe(10)

    const [a, b] = await Promise.all([
      repo.claimRows(org.id, job.id, 5, 120),
      repo.claimRows(org.id, job.id, 5, 120),
    ])
    const ids = [...a, ...b].map((r) => r.id)
    expect(new Set(ids).size).toBe(ids.length)
    expect(ids.length).toBeLessThanOrEqual(10)
    expect([...a, ...b].every((r) => r.status === "CLAIMED" && r.attempt === 1 && r.lockedUntil)).toBe(true)

    // Whatever is left is claimed next, in row order, then nothing remains claimable.
    const rest = await repo.claimRows(org.id, job.id, 10, 120)
    expect(new Set([...ids, ...rest.map((r) => r.id)]).size).toBe(10)
    expect(await repo.claimRows(org.id, job.id, 10, 120)).toHaveLength(0)
    expect(await repo.remainingRows(org.id, job.id)).toBe(10)
  })

  it("export reader returns only the organization's own rows, by keyset (AC7)", async () => {
    const a = await createUserWithOrganization(t.app)
    const b = await createUserWithOrganization(t.app)
    const mk = (orgId: string, code: string, isActive = true) =>
      ({ orgId, code, name: `Export ${code}`, method: "NET_DAYS", days: 30, isActive }) as never
    await db.insert(paymentTerms).values([mk(a.org.id, "EXA1"), mk(a.org.id, "EXA2"), mk(a.org.id, "EXA3", false), mk(b.org.id, "EXB1")])
    const read = createExportReader(db)
    const mine = await read("payment_term", a.org.id, { limit: 500, includeInactive: false })
    const names = mine.map((r) => r.name)
    expect(names).toEqual(expect.arrayContaining(["Export EXA1", "Export EXA2"]))
    expect(names).not.toContain("Export EXB1")
    expect(names).not.toContain("Export EXA3")
    expect(mine.every((r) => r.orgId === a.org.id)).toBe(true)
    const all = await read("payment_term", a.org.id, { limit: 500, includeInactive: true })
    expect(all.map((r) => r.name)).toContain("Export EXA3")
    const first = await read("payment_term", a.org.id, { limit: 1, includeInactive: true })
    const next = await read("payment_term", a.org.id, { afterId: String(first[0]!.id), limit: 500, includeInactive: true })
    expect(next.map((r) => r.id)).not.toContain(first[0]!.id)
    expect(next.length).toBe(all.length - 1)
  })

  it("claims lowest row numbers first", async () => {
    const { owner, org } = await createUserWithOrganization(t.app)
    const job = await newJob(org.id, owner.id)
    await newRows(org.id, job.id, 6)
    const first = await repo.claimRows(org.id, job.id, 3, 120)
    expect(first.map((r) => r.rowNo).sort()).toEqual([1, 2, 3])
  })

  it("reclaims a row whose lease expired and stops after 3 attempts", async () => {
    const { owner, org } = await createUserWithOrganization(t.app)
    const job = await newJob(org.id, owner.id)
    await newRows(org.id, job.id, 1)
    const expire = () =>
      db.update(importRows).set({ lockedUntil: new Date(Date.now() - 1000) }).where(eq(importRows.jobId, job.id))

    expect((await repo.claimRows(org.id, job.id, 1, 120))[0]!.attempt).toBe(1)
    expect(await repo.claimRows(org.id, job.id, 1, 120)).toHaveLength(0) // lease still valid
    await expire()
    expect((await repo.claimRows(org.id, job.id, 1, 120))[0]!.attempt).toBe(2)
    await expire()
    expect((await repo.claimRows(org.id, job.id, 1, 120))[0]!.attempt).toBe(3)
    await expire()
    expect(await repo.claimRows(org.id, job.id, 1, 120)).toHaveLength(0)
  })

  it("never claims rows of another organization's job", async () => {
    const a = await createUserWithOrganization(t.app)
    const b = await createUserWithOrganization(t.app)
    const job = await newJob(a.org.id, a.owner.id)
    await newRows(a.org.id, job.id, 3)
    expect(await repo.claimRows(b.org.id, job.id, 10, 120)).toHaveLength(0)
    expect(await repo.remainingRows(b.org.id, job.id)).toBe(0)
  })

  it("R12: only one PROCESSING job per organization and lock key", async () => {
    const { owner, org } = await createUserWithOrganization(t.app)
    const j1 = await newJob(org.id, owner.id)
    const j2 = await newJob(org.id, owner.id)
    const j3 = await newJob(org.id, owner.id, { entity: "unit", lockKey: "unit" })

    expect(await repo.transition(org.id, j1.id, ["READY"], "PROCESSING")).toMatchObject({ ok: true })
    expect(await repo.transition(org.id, j2.id, ["READY"], "PROCESSING")).toEqual({ ok: false, reason: "locked" })
    expect(await repo.transition(org.id, j3.id, ["READY"], "PROCESSING")).toMatchObject({ ok: true })

    expect(await repo.transition(org.id, j1.id, ["PROCESSING"], "COMPLETED")).toMatchObject({ ok: true })
    expect(await repo.transition(org.id, j2.id, ["READY"], "PROCESSING")).toMatchObject({ ok: true })
  })

  it("diagnostics counts jobs per status and stalled jobs for one organization only", async () => {
    const a = await createUserWithOrganization(t.app)
    const b = await createUserWithOrganization(t.app)
    await newJob(a.org.id, a.owner.id, { status: "MAPPED" })
    await newJob(a.org.id, a.owner.id, { status: "MAPPED", entity: "unit", lockKey: "unit" })
    const old = new Date(Date.now() - 30 * 60_000)
    await newJob(a.org.id, a.owner.id, { status: "PROCESSING", entity: "vendor", lockKey: "vendor", startedAt: old, lastAdvanceAt: old })
    await newJob(a.org.id, a.owner.id, { status: "PROCESSING", entity: "customer", lockKey: "customer", startedAt: new Date(), lastAdvanceAt: new Date() })
    await newJob(b.org.id, b.owner.id, { status: "MAPPED" })
    expect(await repo.countJobsByStatus(a.org.id)).toEqual({ MAPPED: 2, PROCESSING: 2 })
    expect(await repo.countStalledJobs(a.org.id, new Date(Date.now() - 5 * 60_000))).toBe(1)
    expect(await repo.countStalledJobs(b.org.id, new Date(Date.now() - 5 * 60_000))).toBe(0)
  })

  it("the same lock key in two organizations does not collide", async () => {
    const a = await createUserWithOrganization(t.app)
    const b = await createUserWithOrganization(t.app)
    const ja = await newJob(a.org.id, a.owner.id)
    const jb = await newJob(b.org.id, b.owner.id)
    expect(await repo.transition(a.org.id, ja.id, ["READY"], "PROCESSING")).toMatchObject({ ok: true })
    expect(await repo.transition(b.org.id, jb.id, ["READY"], "PROCESSING")).toMatchObject({ ok: true })
  })

  it("transition is a compare-and-set on status and tenant scoped", async () => {
    const a = await createUserWithOrganization(t.app)
    const b = await createUserWithOrganization(t.app)
    const job = await newJob(a.org.id, a.owner.id, { status: "MAPPED" })
    expect(await repo.transition(a.org.id, job.id, ["READY"], "PROCESSING")).toEqual({ ok: false, reason: "invalid_state" })
    expect(await repo.transition(b.org.id, job.id, ["MAPPED"], "VALIDATING")).toEqual({ ok: false, reason: "not_found" })
    expect((await repo.findJob(a.org.id, job.id))?.status).toBe("MAPPED")
    expect(await repo.findJob(b.org.id, job.id)).toBeNull()
  })

  describe("routes", () => {
    const base = (orgId: string) => `/dataExchange/organizations/${orgId}/data-exchange`

    it("rejects unauthenticated requests", async () => {
      const id = "00000000-0000-4000-8000-000000000000"
      expectFailure(await t.anonymous.get(`${base(id)}/entities`), 401)
      expectFailure(await t.anonymous.get(`${base(id)}/imports`), 401)
      expectFailure(await t.anonymous.get(`${base(id)}/imports/${id}`), 401)
    })

    it("lists the registered entities for the owner and refuses a non-member", async () => {
      const a = await createUserWithOrganization(t.app)
      const b = await createUserWithOrganization(t.app)
      const entities = expectOk(await a.owner.api.get<ListDataExchangeEntitiesResponse>(`${base(a.org.id)}/entities`), 200)
      expect(entities.items.map((e) => e.key).sort()).toEqual(
        ["accounting", "customer", "inventory_adjustment", "item", "item_category", "item_opening_stock", "journal_entry", "opening_balance", "payment_term", "purchase_order", "sales_order", "unit", "unit_conversion", "vendor", "warehouse"].sort()
      )
      expectFailure(await b.owner.api.get(`${base(a.org.id)}/entities`), 403)
      expectFailure(await b.owner.api.get(`${base(a.org.id)}/imports`), 403)
    })

    it("lists and gets jobs, and a job of another organization is not found", async () => {
      const a = await createUserWithOrganization(t.app)
      const b = await createUserWithOrganization(t.app)
      const job = await newJob(a.org.id, a.owner.id, { status: "UPLOADED" })
      await newJob(b.org.id, b.owner.id)

      const list = expectOk(await a.owner.api.get<ImportJobListResponse>(`${base(a.org.id)}/imports`), 200)
      expect(list.total).toBe(1)
      expect(list.items[0]).toMatchObject({ id: job.id, entity: "item", status: "UPLOADED", stalled: false })

      const one = expectOk(await a.owner.api.get<ImportJobDto>(`${base(a.org.id)}/imports/${job.id}`), 200)
      expect(one.id).toBe(job.id)

      expectFailure(
        await b.owner.api.get(`${base(b.org.id)}/imports/${job.id}`),
        404,
        DataExchangeErrorCode.DATA_EXCHANGE_JOB_NOT_FOUND
      )
      expectFailure(await b.owner.api.get(`${base(a.org.id)}/imports/${job.id}`), 403)
    })

    it("filters the list by status and entity", async () => {
      const a = await createUserWithOrganization(t.app)
      await newJob(a.org.id, a.owner.id, { status: "UPLOADED" })
      await newJob(a.org.id, a.owner.id, { status: "READY", entity: "unit", lockKey: "unit" })
      const q = (s: string) => a.owner.api.get<ImportJobListResponse>(`${base(a.org.id)}/imports?${s}`)
      expect(expectOk(await q("status=READY"), 200).items.map((j) => j.entity)).toEqual(["unit"])
      expect(expectOk(await q("entity=item"), 200).total).toBe(1)
    })

    it("exports through a job and downloads it with safe headers; refuses other callers and expired files (AC24)", async () => {
      const a = await createUserWithOrganization(t.app)
      const b = await createUserWithOrganization(t.app)
      const ex = `${base(a.org.id)}/exports`
      const created = expectOk(
        await a.owner.api.post<ExportJobDto>(ex, { json: { entity: "payment_term", format: "csv" } }),
        201
      )
      let progress: AdvanceExportResponse
      do {
        progress = expectOk(await a.owner.api.post<AdvanceExportResponse>(`${ex}/${created.id}/advance`, { json: {} }), 200)
      } while (!progress.done)
      expect(progress.job.status).toBe("READY")
      expect(progress.job.sha256).toMatch(/^[0-9a-f]{64}$/)

      const file = await a.owner.api.get(`${ex}/${created.id}/download`)
      expect(file.status).toBe(200)
      expect(file.headers.get("cache-control")).toBe("no-store")
      expect(file.headers.get("x-content-type-options")).toBe("nosniff")
      expect(file.headers.get("content-disposition")).toMatch(/^attachment; filename="payment_term-\d{8}-\d{4}\.csv"$/)
      expect(String((file.body as { message: string }).message)).toContain("name,method,days,isActive")

      expectFailure(await t.anonymous.get(`${ex}/${created.id}/download`), 401)
      // A caller outside the organization learns nothing about the job.
      expectFailure(await b.owner.api.get(`${ex}/${created.id}/download`), 404, DataExchangeErrorCode.DATA_EXCHANGE_JOB_NOT_FOUND)
      expectFailure(
        await b.owner.api.get(`${base(b.org.id)}/exports/${created.id}/download`),
        404,
        DataExchangeErrorCode.DATA_EXCHANGE_JOB_NOT_FOUND
      )

      const exportRepo = createExportRepository({ db })
      await exportRepo.patchJob(a.org.id, created.id, { expiresAt: new Date(Date.now() - 1000) })
      expectFailure(await a.owner.api.get(`${ex}/${created.id}/download`), 410, DataExchangeErrorCode.EXPORT_EXPIRED)
    })
  })
})
