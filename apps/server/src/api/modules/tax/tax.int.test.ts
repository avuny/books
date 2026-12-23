import { beforeAll, describe, expect, it } from "vitest"
import { randomUUID } from "node:crypto"
import { eq } from "drizzle-orm"
import { parties, salesInvoices, salesOrders, taxCodes, taxLines, taxRates } from "@avuny/db"
import { db } from "../../db.js"
import { createTestApp, createUserWithOrganization } from "../../test-support/index.js"
import { createTaxRepository } from "./tax.repository.js"
import { createTaxService } from "./tax.service.js"

/** TEST rates only, not statutory figures. */
const TEST_RATE_10 = 1000
const TEST_RATE_12 = 1200

describe("tax storage and service (integration)", { timeout: 120_000 }, () => {
  let orgA: string
  let orgB: string
  let actorA: string
  let currencyA: string
  const repo = createTaxRepository({ db })
  const service = createTaxService({
    repository: repo,
    transaction: (fn) => db.transaction(fn),
    authorize: async () => true,
    activityLog: { record: async () => undefined },
  })

  const mkCode = async (orgId: string, over: Partial<Parameters<typeof service.createCode>[2]> = {}) => {
    const r = await service.createCode(actorA, orgId, {
      code: `V_${randomUUID().slice(0, 8)}`,
      nameEn: "Test tax",
      nameAr: "ضريبة اختبار",
      kind: "VAT",
      direction: "SALES",
      behavior: "ADDED",
      ...over,
    })
    if (!r.success) throw new Error(r.error)
    return r.data
  }
  const activate = async (orgId: string, id: string) => {
    expect((await service.signOffCode(actorA, orgId, id)).success).toBe(true)
    expect((await service.activateCode(actorA, orgId, id)).success).toBe(true)
  }

  beforeAll(async () => {
    const t = await createTestApp()
    const a = await createUserWithOrganization(t.app)
    const b = await createUserWithOrganization(t.app)
    orgA = a.org.id
    orgB = b.org.id
    actorA = a.owner.id
    currencyA = a.org.defaultCurrency
  })

  it("keeps a tax code private to its organization", async () => {
    const c = await mkCode(orgA)
    expect(await repo.findCodeById(orgB, c.id)).toBeNull()
    expect(await repo.findCodesByIds(orgB, [c.id])).toEqual([])
    expect((await repo.listCodes(orgB)).some((x) => x.id === c.id)).toBe(false)
    const refused = await service.activateCode(actorA, orgB, c.id)
    expect(refused.success).toBe(false)
  })

  it("allows the same code string in two organizations and refuses it twice in one, case insensitive", async () => {
    const code = `DUP_${randomUUID().slice(0, 6)}`
    await mkCode(orgA, { code })
    await mkCode(orgB, { code })
    const again = await service.createCode(actorA, orgA, { code: code.toLowerCase(), nameEn: "x", nameAr: "x", kind: "VAT", direction: "SALES", behavior: "ADDED" })
    expect(again.success).toBe(false)
    if (!again.success) expect(again.error).toBe("TAX_CODE_TAKEN")
  })

  it("the database refuses a rate that points at another organization's code", async () => {
    const c = await mkCode(orgA)
    await expect(db.insert(taxRates).values({ orgId: orgB, taxCodeId: c.id, rateBps: TEST_RATE_10, effectiveFrom: "2026-01-01" })).rejects.toThrow()
  })

  it("the database refuses an ACTIVE statutory code without sign-off", async () => {
    const c = await mkCode(orgA)
    await expect(db.update(taxCodes).set({ status: "ACTIVE" }).where(eq(taxCodes.id, c.id))).rejects.toThrow()
  })

  it("the service refuses activation without sign-off", async () => {
    const c = await mkCode(orgA)
    const r = await service.activateCode(actorA, orgA, c.id)
    expect(r.success).toBe(false)
    if (!r.success) expect(r.error).toBe("TAX_SIGNOFF_REQUIRED")
  })

  it("selects the rate by tax date, closes the previous row, refuses overlap, one open row per code", async () => {
    const c = await mkCode(orgA)
    expect((await service.createRate(actorA, orgA, { taxCodeId: c.id, rateBps: TEST_RATE_10, effectiveFrom: "2026-01-01" })).success).toBe(true)
    expect((await service.createRate(actorA, orgA, { taxCodeId: c.id, rateBps: TEST_RATE_12, effectiveFrom: "2026-07-01" })).success).toBe(true)
    const overlap = await service.createRate(actorA, orgA, { taxCodeId: c.id, rateBps: 500, effectiveFrom: "2026-03-01" })
    expect(overlap.success).toBe(false)
    if (!overlap.success) expect(overlap.error).toBe("TAX_RATE_OVERLAP")

    expect((await repo.findEffectiveRate(orgA, c.id, "2025-12-31"))?.rateBps).toBeUndefined()
    expect((await repo.findEffectiveRate(orgA, c.id, "2026-01-01"))?.rateBps).toBe(TEST_RATE_10)
    expect((await repo.findEffectiveRate(orgA, c.id, "2026-06-30"))?.rateBps).toBe(TEST_RATE_10)
    expect((await repo.findEffectiveRate(orgA, c.id, "2026-07-01"))?.rateBps).toBe(TEST_RATE_12)
    expect(await repo.findEffectiveRate(orgB, c.id, "2026-07-01")).toBeNull()

    // two writers for one code: the partial unique index allows only one open ended row
    await expect(db.insert(taxRates).values({ orgId: orgA, taxCodeId: c.id, rateBps: 1, effectiveFrom: "2027-01-01" })).rejects.toThrow()
  })

  it("late dated documents use the old rate and a stored snapshot is unchanged after a rate change", async () => {
    const c = await mkCode(orgA)
    await service.createRate(actorA, orgA, { taxCodeId: c.id, rateBps: TEST_RATE_10, effectiveFrom: "2026-01-01" })
    await activate(orgA, c.id)
    const req = (taxDate: string) => ({ taxDate, direction: "SALES" as const, lines: [{ lineId: randomUUID(), amountMinor: 10000n, taxCodeId: c.id }] })

    const first = await service.calculate(orgA, req("2026-03-01"))
    if (!first.success) throw new Error(first.error)
    const docId = randomUUID()
    await db.transaction(async (tx) => {
      const w = await service.writeSnapshot(orgA, "SALES_INVOICE", docId, first.data.snapshot, tx)
      expect(w.success).toBe(true)
    })

    // A new rate clears the sign-off and returns the code to DRAFT; a person re-signs the new rate set.
    await service.createRate(actorA, orgA, { taxCodeId: c.id, rateBps: TEST_RATE_12, effectiveFrom: "2026-07-01" })
    await activate(orgA, c.id)
    const late = await service.calculate(orgA, req("2026-03-01"))
    const current = await service.calculate(orgA, req("2026-08-01"))
    if (!late.success || !current.success) throw new Error("calc")
    expect(late.data.output.totals.taxMinor).toBe(1000n)
    expect(current.data.output.totals.taxMinor).toBe(1200n)

    const stored = await service.listTaxLines(orgA, "SALES_INVOICE", docId)
    expect(stored).toHaveLength(1)
    expect(stored[0]).toMatchObject({ rateBps: TEST_RATE_10, taxMinor: 1000n, baseMinor: 10000n, taxDate: "2026-03-01" })
    expect(await service.listTaxLines(orgB, "SALES_INVOICE", docId)).toEqual([])
  })

  it("a posted document's tax report is unchanged after the tax label is renamed in both locales (#2075)", async () => {
    const c = await mkCode(orgA)
    await service.createRate(actorA, orgA, { taxCodeId: c.id, rateBps: TEST_RATE_10, effectiveFrom: "2026-01-01" })
    await activate(orgA, c.id)

    // Posted sales invoice header, inserted directly (precedent:
    // sales-invoice.repository.int.test.ts); the report joins snapshots to POSTED headers only.
    const suffix = randomUUID().slice(0, 8)
    const [party] = await db
      .insert(parties)
      .values({ orgId: orgA, partyType: "ORGANIZATION", displayName: "Report Customer" })
      .returning()
    const [order] = await db
      .insert(salesOrders)
      .values({ orgId: orgA, number: `SO-2075-${suffix}`, partyId: party!.id, orderDate: "2026-03-01", currency: currencyA })
      .returning()
    const [invoice] = await db
      .insert(salesInvoices)
      .values({
        orgId: orgA,
        number: `INV-2075-${suffix}`,
        salesOrderId: order!.id,
        partyId: party!.id,
        invoiceDate: "2026-03-01",
        dueDate: "2026-03-15",
        currency: currencyA,
        subtotalAmount: 10000,
        totalAmount: 11000,
        status: "POSTED",
      })
      .returning()

    const calc = await service.calculate(orgA, {
      taxDate: "2026-03-01",
      direction: "SALES",
      lines: [{ lineId: randomUUID(), amountMinor: 10000n, taxCodeId: c.id }],
    })
    if (!calc.success) throw new Error(calc.error)
    await db.transaction(async (tx) => {
      const w = await service.writeSnapshot(orgA, "SALES_INVOICE", invoice!.id, calc.data.snapshot, tx)
      expect(w.success).toBe(true)
    })

    const linesReport = async () => {
      const r = await service.taxLinesReport(actorA, orgA, "2026-03-01", "2026-03-31", 10)
      if (!r.success) throw new Error(r.error)
      return r.data
    }
    const vatReport = async () => {
      const r = await service.vatSummaryReport(actorA, orgA, "2026-03-01", "2026-03-31")
      if (!r.success) throw new Error(r.error)
      return r.data
    }

    const beforeLines = await linesReport()
    expect(beforeLines.lines).toHaveLength(1)
    expect(beforeLines.lines[0]).toMatchObject({
      documentType: "SALES_INVOICE",
      documentId: invoice!.id,
      documentNumber: invoice!.number,
      taxCodeId: c.id,
      code: c.code,
      rateBps: TEST_RATE_10,
      baseMinor: "10000",
      taxMinor: "1000",
      taxDate: "2026-03-01",
    })
    // The report surface carries no label at all (TaxReportLineSchema).
    expect(beforeLines.lines[0]).not.toHaveProperty("nameAr")
    expect(beforeLines.lines[0]).not.toHaveProperty("nameTranslations")
    const beforeVat = await vatReport()
    const beforeSnapshot = await service.listTaxLines(orgA, "SALES_INVOICE", invoice!.id)

    // Rename the label in both locales; assert the rename really landed so equality below is not vacuous.
    const renamed = await service.updateCode(actorA, orgA, c.id, {
      nameEn: "Renamed test tax",
      nameTranslations: { ar: "ضريبة معاد تسميتها" },
    })
    expect(renamed.success).toBe(true)
    const row = await repo.findCodeById(orgA, c.id)
    expect(row?.nameEn).toBe("Renamed test tax")
    expect(row?.nameAr).toBe("ضريبة معاد تسميتها")
    expect(row?.nameTranslations).toEqual({ ar: "ضريبة معاد تسميتها" })
    expect(row?.status).toBe("ACTIVE")

    expect(await linesReport()).toEqual(beforeLines)
    expect(await vatReport()).toEqual(beforeVat)
    expect(await service.listTaxLines(orgA, "SALES_INVOICE", invoice!.id)).toEqual(beforeSnapshot)
  })

  it("TAX_RATE_NOT_EFFECTIVE before the first rate, never a silent zero", async () => {
    const c = await mkCode(orgA)
    await service.createRate(actorA, orgA, { taxCodeId: c.id, rateBps: TEST_RATE_10, effectiveFrom: "2026-01-01" })
    await activate(orgA, c.id)
    const r = await service.calculate(orgA, { taxDate: "2025-06-01", direction: "SALES", lines: [{ lineId: randomUUID(), amountMinor: 100n, taxCodeId: c.id }] })
    expect(r.success).toBe(false)
    if (!r.success) expect(r.error).toBe("TAX_RATE_NOT_EFFECTIVE")
  })

  it("a second snapshot for the same document line is refused and the first rows stay", async () => {
    const c = await mkCode(orgA)
    await service.createRate(actorA, orgA, { taxCodeId: c.id, rateBps: TEST_RATE_10, effectiveFrom: "2026-01-01" })
    await activate(orgA, c.id)
    const calc = await service.calculate(orgA, { taxDate: "2026-03-01", direction: "SALES", lines: [{ lineId: randomUUID(), amountMinor: 5000n, taxCodeId: c.id }] })
    if (!calc.success) throw new Error(calc.error)
    const docId = randomUUID()
    await db.transaction(async (tx) => void (await service.writeSnapshot(orgA, "SALES_INVOICE", docId, calc.data.snapshot, tx)))
    const second = await db.transaction((tx) => service.writeSnapshot(orgA, "SALES_INVOICE", docId, calc.data.snapshot, tx)).catch(() => null)
    // a unique violation inside a transaction aborts it, so the service result may surface as a rejection
    if (second) expect(second.success).toBe(false)
    expect(await service.listTaxLines(orgA, "SALES_INVOICE", docId)).toHaveLength(1)
  })

  it("rows of tax_lines carry the organization id and cannot reference another organization's code", async () => {
    const c = await mkCode(orgA)
    await expect(
      db.insert(taxLines).values({
        orgId: orgB,
        documentType: "SALES_INVOICE",
        documentId: randomUUID(),
        lineId: randomUUID(),
        position: 0,
        taxCodeId: c.id,
        rateBps: 0,
        behavior: "ADDED",
        baseMinor: 0n,
        taxMinor: 0n,
        recoverable: true,
        taxDate: "2026-01-01",
      })
    ).rejects.toThrow()
  })
})
