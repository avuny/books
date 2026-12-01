import { describe, expect, it } from "vitest"
import { PACKAGE_SCOPE_KEYS, type TargetField } from "@avuny/contracts"
import { createDataExchangeService, EXPORT_SYNC_MAX_ROWS } from "./data-exchange.service.js"
import type { DataExchangeRepository } from "./data-exchange.types.js"
import type { ExportReader } from "./export-read.js"
import { PACKAGE_SCOPES } from "./migration-package.js"
import { openMigrationPackage } from "./package-open.js"

const ORG = "11111111-1111-4111-8111-111111111111"
const ME = "22222222-2222-4222-8222-222222222222"

const targets: TargetField[] = [
  { key: "name", label: { en: "Name", ar: "الاسم" }, required: true, importable: true, type: "text" },
  { key: "symbol", label: { en: "Symbol", ar: "الرمز" }, required: false, importable: true, type: "text" },
]

function setup(opts: { counts?: Record<string, number>; allowed?: string[] } = {}) {
  const counts = opts.counts ?? { unit: 2, customer: 1 }
  const allowed = new Set(opts.allowed ?? ["export:unit", "export:customer"])
  const exportRows: ExportReader = async (entity, _org, o) => {
    const all = Array.from({ length: counts[entity] ?? 0 }, (_, i) => ({ id: String(i + 1).padStart(6, "0"), name: `${entity} ${i}`, symbol: `s${i}` }))
    return all.filter((r) => !o.afterId || r.id > o.afterId).slice(0, o.limit)
  }
  return createDataExchangeService({
    repository: {} as DataExchangeRepository,
    permissions: { check: async (_a, key) => allowed.has(key) },
    entities: [
      { key: "unit", label: { en: "Units", ar: "وحدات" } },
      { key: "customer", label: { en: "Customers", ar: "عملاء" } },
    ],
    targets: () => targets,
    exportRows,
    now: () => new Date("2026-12-01T00:30:00Z"),
  })
}

describe("exportPackage", () => {
  it("builds a ZIP the package opener reads back, in dependency order", async () => {
    const r = await setup().exportPackage(ME, ORG, { scope: "MASTER_DATA" })
    expect(r).toMatchObject({ success: true })
    const d = (r as { data: { content: string; entities: { entity: string; rowCount: number }[]; skipped: { entity: string; reason: string }[]; fileName: string } }).data
    expect(d.fileName).toBe("migration-package-20261201-0030.zip")
    expect(d.entities).toEqual([{ entity: "unit", rowCount: 2 }, { entity: "customer", rowCount: 1 }])
    const opened = openMigrationPackage(new Uint8Array(Buffer.from(d.content, "base64")))
    expect(opened.ok).toBe(true)
    if (opened.ok) {
      expect(opened.steps.map((s) => s.entity)).toEqual(["unit", "customer"])
      expect(opened.steps[0]!.csv.toString("utf8")).toBe("name,symbol\nunit 0,s0\nunit 1,s1\n")
    }
  })

  it("lists entities it cannot or may not export instead of hiding them", async () => {
    const r = await setup({ allowed: ["export:unit"] }).exportPackage(ME, ORG, { scope: "MASTER_DATA" })
    const d = (r as { data: { entities: { entity: string }[]; skipped: { entity: string; reason: string }[] } }).data
    expect(d.entities.map((e) => e.entity)).toEqual(["unit"])
    expect(d.skipped).toContainEqual({ entity: "customer", reason: "NOT_ALLOWED" })
    expect(d.skipped).toContainEqual({ entity: "vendor", reason: "NOT_SUPPORTED" })
  })

  it("fails when the caller may export nothing", async () => {
    expect(await setup({ allowed: [] }).exportPackage(ME, ORG, { scope: "MASTER_DATA" })).toMatchObject({ error: "DATA_EXCHANGE_FORBIDDEN" })
  })

  it("fails the whole package when one entity is above the sync limit", async () => {
    const r = await setup({ counts: { unit: 2, customer: EXPORT_SYNC_MAX_ROWS + 1 } }).exportPackage(ME, ORG, { scope: "MASTER_DATA" })
    expect(r).toMatchObject({ error: "EXPORT_TOO_LARGE" })
  })

  it("keeps the contract scope keys equal to the server scopes", () => {
    expect([...PACKAGE_SCOPE_KEYS].sort()).toEqual(Object.keys(PACKAGE_SCOPES).sort())
  })
})
