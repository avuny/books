import { describe, expect, it } from "vitest"
import type { TargetField } from "@avuny/contracts"
import { createDataExchangeService, EXPORT_SYNC_MAX_ROWS } from "./data-exchange.service.js"
import type { DataExchangeRepository } from "./data-exchange.types.js"
import type { ExportReader } from "./export-read.js"

const ORG = "11111111-1111-4111-8111-111111111111"
const ME = "22222222-2222-4222-8222-222222222222"

const targets: TargetField[] = [
  { key: "name", label: { en: "Name", ar: "الاسم" }, required: true, importable: true, type: "text" },
  { key: "days", label: { en: "Days", ar: "الأيام" }, required: false, importable: true, type: "integer" },
  { key: "isActive", label: { en: "Active", ar: "نشط" }, required: false, importable: true, type: "boolean" },
]

function setup(total: number, allowed = true, rowOf: (i: number) => Record<string, unknown> = (i) => ({ name: `n${i}`, days: i, isActive: true })) {
  const calls: { afterId?: string; limit: number; includeInactive: boolean }[] = []
  const all = Array.from({ length: total }, (_, i) => ({ id: String(i + 1).padStart(6, "0"), ...rowOf(i) }))
  const exportRows: ExportReader = async (_e, org, o) => {
    expect(org).toBe(ORG)
    calls.push(o)
    return all.filter((r) => !o.afterId || r.id > o.afterId).slice(0, o.limit)
  }
  const service = createDataExchangeService({
    repository: {} as DataExchangeRepository,
    permissions: { check: async (_a, key) => allowed && key === "export:payment-term" },
    entities: [{ key: "payment_term", label: { en: "Payment terms", ar: "شروط الدفع" } }],
    targets: () => targets,
    exportRows,
    now: () => new Date("2026-11-29T09:05:00Z"),
  })
  return { service, calls }
}

const body = (over: object = {}) => ({
  entity: "payment_term", format: "csv" as const, fields: [], includeInactive: false,
  csv: { delimiter: "comma" as const, bom: false, lineEnding: "lf" as const, quoteAll: false }, ...over,
})

describe("exportSync", () => {
  it("exports all descriptor fields as CSV", async () => {
    const r = await setup(2).service.exportSync(ME, ORG, body())
    expect(r).toMatchObject({ success: true, data: { fileName: "payment_term-20261129-0905.csv", rowCount: 2 } })
    expect((r as { data: { content: string } }).data.content).toBe("name,days,isActive\nn0,0,true\nn1,1,true\n")
  })

  it("keeps the chosen fields in the chosen order, and JSON output", async () => {
    const r = await setup(1).service.exportSync(ME, ORG, body({ format: "json", fields: ["days", "name"] }))
    expect(JSON.parse((r as { data: { content: string } }).data.content)).toEqual([{ days: 0, name: "n0" }].map((x) => ({ days: x.days, name: x.name })))
  })

  it("pages by keyset, not by offset", async () => {
    const { service, calls } = setup(1_200)
    const r = await service.exportSync(ME, ORG, body())
    expect(r).toMatchObject({ success: true, data: { rowCount: 1_200 } })
    expect(calls.map((c) => c.afterId)).toEqual([undefined, "000500", "001000"])
  })

  it("refuses more than the sync limit", async () => {
    const r = await setup(EXPORT_SYNC_MAX_ROWS + 1).service.exportSync(ME, ORG, body())
    expect(r).toMatchObject({ error: "EXPORT_TOO_LARGE" })
  })

  it("rejects unknown or repeated fields, other entities, and a missing permission", async () => {
    const { service } = setup(1)
    expect(await service.exportSync(ME, ORG, body({ fields: ["secret"] }))).toMatchObject({ error: "EXPORT_FIELD_FORBIDDEN" })
    expect(await service.exportSync(ME, ORG, body({ fields: ["name", "name"] }))).toMatchObject({ error: "EXPORT_FIELD_FORBIDDEN" })
    expect(await service.exportSync(ME, ORG, body({ entity: "nope" }))).toMatchObject({ error: "EXPORT_ENTITY_UNSUPPORTED" })
    expect(await setup(1, false).service.exportSync(ME, ORG, body())).toMatchObject({ error: "DATA_EXCHANGE_FORBIDDEN" })
  })

  it("returns XLSX as base64 and keeps it off the job path", async () => {
    const { service } = setup(2)
    const r = (await service.exportSync(ME, ORG, body({ format: "xlsx" }))) as { data: { encoding: string; content: string; fileName: string; contentType: string } }
    expect(r.data.encoding).toBe("base64")
    expect(r.data.fileName).toBe("payment_term-20261129-0905.xlsx")
    expect(Buffer.from(r.data.content, "base64").subarray(0, 2).toString()).toBe("PK")
  })

  it("neutralizes formulas in exported text (AC8)", async () => {
    const r = await setup(1, true, () => ({ name: "=HYPERLINK(1)", days: 5, isActive: false })).service.exportSync(ME, ORG, body())
    expect((r as { data: { content: string } }).data.content).toBe("name,days,isActive\n'=HYPERLINK(1),5,false\n")
  })
})
