import { createHash } from "node:crypto"
import { and, inArray, isNull } from "drizzle-orm"
import { units } from "@avuny/db"
import { beforeAll, describe, expect, it } from "vitest"
import { UnitConversionErrorCode } from "@avuny/contracts/unit-conversion"
import type {
  AdvanceExportResponse,
  AdvanceImportResponse,
  ExportJobDto,
  ImportJobActionResponse,
  ImportJobDto,
  ImportPreviewResponse,
  ImportRejectedReport,
} from "@avuny/contracts"
import { createTestApp, createUserWithOrganization, expectOk, type TestApp } from "../../test-support/index.js"
import { normalizeDecimal } from "../unit-conversion/unit-conversion.rules.js"

// #571 (U5): a conversion rule leaves one organisation as CSV and enters another, by unit symbol.
// The pair is the natural key, so a rule that the target organisation does not have is a CREATE, and
// the module's own rules (same type, direct only, no reverse duplicate) still apply on the way in.
describe("unit conversions travel by symbol (integration)", () => {
  let t: TestApp
  const id: Record<string, string> = {}

  beforeAll(async () => {
    t = await createTestApp()
    const db = (await import("../../db.js")).db
    const rows = await db
      .select({ id: units.id, symbol: units.symbol })
      .from(units)
      .where(and(isNull(units.orgId), inArray(units.symbol, ["kg", "g", "lb"])))
    for (const r of rows) id[r.symbol] = r.id
  })

  it("exports lb to kg from one organisation and creates it in another", async () => {
    const a = await createUserWithOrganization(t.app)
    const b = await createUserWithOrganization(t.app)

    // lb -> kg is not one of the seeded rules, so it is a real new rule rather than an update.
    expectOk(
      await a.owner.api.post(`/unitConversion/organizations/${a.org.id}/unit-conversions`, {
        json: { fromUnitId: id.lb, toUnitId: id.kg, factor: "0.45359237" },
      }),
      201
    )

    const ex = `/dataExchange/organizations/${a.org.id}/data-exchange/exports`
    const created = expectOk(
      await a.owner.api.post<ExportJobDto>(ex, { json: { entity: "unit_conversion", format: "csv" } }),
      201
    )
    let progress: AdvanceExportResponse
    do {
      progress = expectOk(await a.owner.api.post<AdvanceExportResponse>(`${ex}/${created.id}/advance`, { json: {} }), 200)
    } while (!progress.done)
    const file = await a.owner.api.get(`${ex}/${created.id}/download`)
    expect(file.status).toBe(200)
    const csv = String((file.body as { message: string }).message).replace(/^\ufeff/, "").trim()
    const lines = csv.split(/\r?\n/)
    const headers = lines[0]!.split(",")
    const rows = lines.slice(1).map((l) => l.split(","))

    // The file carries symbols a person can read, not two uuids.
    expect(headers).toContain("fromUnit")
    expect(headers).toContain("toUnit")
    const lbRow = rows.find((r) => r[headers.indexOf("fromUnit")] === "lb")!
    expect(lbRow[headers.indexOf("toUnit")]).toBe("kg")
    // numeric(24,12) pads the stored factor to twelve decimals; compare the value, not the padding.
    expect(normalizeDecimal(lbRow[headers.indexOf("factor")]!)).toBe("0.45359237")

    const base = `/dataExchange/organizations/${b.org.id}/data-exchange/imports`
    const job = expectOk(
      await b.owner.api.post<ImportJobDto>(base, {
        json: {
          entity: "unit_conversion",
          fileName: "unit-conversions.csv",
          fileSize: csv.length,
          fileSha256: createHash("sha256").update(csv).digest("hex"),
          parseSettings: { format: "csv" },
          mode: "UPSERT",
        },
      }),
      201
    )
    expectOk(
      await b.owner.api.post(`${base}/${job.id}/rows`, { json: { headers, rows, startRowNo: 1, done: true } }),
      200
    )
    expectOk(
      await b.owner.api.put(`${base}/${job.id}/mapping`, {
        json: {
          version: 1,
          entity: "unit_conversion",
          source: { system: "generic" },
          format: {},
          rules: headers.map((h) => ({ target: h, from: { column: h }, steps: [] })),
        },
      }),
      200
    )
    let validation
    do {
      validation = expectOk(await b.owner.api.post(`${base}/${job.id}/validate`, { json: {} }), 200)
    } while ((validation as { done?: boolean }).done === false)

    const preview = expectOk(await b.owner.api.get<ImportPreviewResponse>(`${base}/${job.id}/preview`), 200)
    expect(preview.actions.REJECT ?? 0).toBe(0)
    expect(preview.actions.CREATE ?? 0).toBe(1)

    const start = expectOk(await b.owner.api.post<ImportJobActionResponse>(`${base}/${job.id}/start`, { json: {} }), 200)
    expect(start.job.status).toBe("PROCESSING")
    let step: AdvanceImportResponse
    do {
      step = expectOk(await b.owner.api.post<AdvanceImportResponse>(`${base}/${job.id}/advance`, { json: {} }), 200)
    } while (step.remaining > 0)
    expect(step.job.status).toBe("COMPLETED")
    // Carry the rejected rows in the failure message: a bare count tells nobody which rule refused.
    const rejected1 = expectOk(await b.owner.api.get<ImportRejectedReport>(`${base}/${job.id}/rejected`), 200)
    expect(step.job.failedCount, rejected1.csv).toBe(0)
    expect(step.job.createdCount, rejected1.csv).toBe(1)

    // The rule is in the target organisation, with the factor the file carried.
    const lookup = expectOk(
      await b.owner.api.get<{ factor: string | null; inverse: boolean }>(
        `/unitConversion/organizations/${b.org.id}/unit-conversions/lookup?fromUnitId=${id.lb}&toUnitId=${id.kg}`
      ),
      200
    )
    expect(normalizeDecimal(String(lookup.factor))).toBe("0.45359237")
    expect(lookup.inverse).toBe(false)
  })

  it("refuses a cross-type pair and the reverse of a rule that already exists", async () => {
    const { owner, org } = await createUserWithOrganization(t.app)
    const base = `/dataExchange/organizations/${org.id}/data-exchange/imports`
    // kg -> g is one of the seeded rules, so its reverse and a cross-type pair are the two ways a
    // file can ask for something the module refuses; lb -> g is same-type with no rule yet.
    const headers = ["fromUnit", "toUnit", "factor"]
    const rows = [
      ["g", "kg", "0.001"],
      ["kg", "L", "1"],
      ["lb", "g", "453.59237"],
    ]
    const csv = [headers.join(","), ...rows.map((r) => r.join(","))].join("\n")
    const job = expectOk(
      await owner.api.post<ImportJobDto>(base, {
        json: {
          entity: "unit_conversion",
          fileName: "bad-conversions.csv",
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
          entity: "unit_conversion",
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

    expectOk(await owner.api.post<ImportJobActionResponse>(`${base}/${job.id}/start`, { json: {} }), 200)
    let step: AdvanceImportResponse
    do {
      step = expectOk(await owner.api.post<AdvanceImportResponse>(`${base}/${job.id}/advance`, { json: {} }), 200)
    } while (step.remaining > 0)
    // Two rows are refused on purpose, so the job finishes with errors rather than clean.
    expect(step.job.status).toBe("COMPLETED_WITH_ERRORS")

    // The good row is written; the two the module refuses are reported, not silently dropped.
    const rejected = expectOk(await owner.api.get<ImportRejectedReport>(`${base}/${job.id}/rejected`), 200)
    expect(step.job.createdCount, rejected.csv).toBe(1)
    expect(step.job.failedCount, rejected.csv).toBe(2)
    expect(rejected.rowCount).toBe(2)
    expect(rejected.csv).toContain(UnitConversionErrorCode.UNIT_CONVERSION_DUPLICATE)
    expect(rejected.csv).toContain(UnitConversionErrorCode.UNIT_CONVERSION_TYPE_MISMATCH)
  })
})
