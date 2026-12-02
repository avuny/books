import { beforeAll, describe, expect, it } from "vitest"
import type { ExportPackageResponse, PackagePlanResponse } from "@avuny/contracts"
import { DataExchangeErrorCode } from "@avuny/contracts"
import { createTestApp, createUserWithOrganization, expectFailure, expectOk, type TestApp } from "../../test-support/index.js"

/** Route-level tests for the migration package: build a ZIP, open it again, and the refusals. */
describe("migration package routes (integration)", () => {
  let t: TestApp
  const base = (orgId: string) => `/dataExchange/organizations/${orgId}/data-exchange/packages`

  beforeAll(async () => {
    t = await createTestApp()
  })

  it("builds a package and opens it again with the same entities, in dependency order", async () => {
    const a = await createUserWithOrganization(t.app)
    const built = expectOk(await a.owner.api.post<ExportPackageResponse>(`${base(a.org.id)}/export`, { json: { scope: "MASTER_DATA" } }), 200)
    expect(built.encoding).toBe("base64")
    expect(built.fileName.endsWith(".zip")).toBe(true)
    expect(built.entities.length).toBeGreaterThan(0)
    const bytes = new Uint8Array(Buffer.from(built.content, "base64"))
    // A ZIP starts with "PK".
    expect(bytes[0]).toBe(0x50)
    expect(bytes[1]).toBe(0x4b)

    const plan = expectOk(await a.owner.api.post<PackagePlanResponse>(`${base(a.org.id)}/open`, { raw: bytes }), 200)
    expect(plan.scope).toBe("MASTER_DATA")
    expect(plan.entities.map((e) => e.entity)).toEqual(built.entities.map((e) => e.entity))
    expect(plan.entities.map((e) => e.rowCount)).toEqual(built.entities.map((e) => e.rowCount))
    expect(plan.entities.every((e) => e.allowed)).toBe(true)
  })

  it("reports every entity of the scope either in the package or as skipped, never silently", async () => {
    const a = await createUserWithOrganization(t.app)
    const built = expectOk(await a.owner.api.post<ExportPackageResponse>(`${base(a.org.id)}/export`, { json: { scope: "FULL" } }), 200)
    const inPackage = built.entities.map((e) => e.entity)
    expect(new Set([...inPackage, ...built.skipped.map((s) => s.entity)]).size).toBe(inPackage.length + built.skipped.length)
    for (const s of built.skipped) expect(["NOT_ALLOWED", "NOT_SUPPORTED"]).toContain(s.reason)
  })

  it("defaults the scope to MASTER_DATA and rejects an unknown scope", async () => {
    const a = await createUserWithOrganization(t.app)
    const built = expectOk(await a.owner.api.post<ExportPackageResponse>(`${base(a.org.id)}/export`, { json: {} }), 200)
    expect(built.entities.length).toBeGreaterThan(0)
    expectFailure(await a.owner.api.post(`${base(a.org.id)}/export`, { json: { scope: "EVERYTHING" } }), 422)
  })

  it("refuses an empty body, a file that is not a ZIP, and callers without access", async () => {
    const a = await createUserWithOrganization(t.app)
    const b = await createUserWithOrganization(t.app)
    expectFailure(await a.owner.api.post(`${base(a.org.id)}/open`, { raw: new Uint8Array(0) }), 422, DataExchangeErrorCode.IMPORT_FILE_EMPTY)
    expectFailure(await a.owner.api.post(`${base(a.org.id)}/open`, { raw: new TextEncoder().encode("this is not a zip file") }), 422, DataExchangeErrorCode.IMPORT_FILE_UNREADABLE)
    // Another organization's owner has no access here.
    expectFailure(await b.owner.api.post(`${base(a.org.id)}/export`, { json: { scope: "MASTER_DATA" } }), 403)
    expectFailure(await b.owner.api.post(`${base(a.org.id)}/open`, { raw: new Uint8Array([1, 2, 3]) }), 403)
    expectFailure(await t.anonymous.post(`${base(a.org.id)}/export`, { json: {} }), 401)
    expectFailure(await t.anonymous.post(`${base(a.org.id)}/open`, { raw: new Uint8Array([1]) }), 401)
  })
})
