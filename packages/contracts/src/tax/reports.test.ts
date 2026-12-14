import { describe, expect, it } from "vitest"
import { buildReconciliation, buildVatSummary, buildWithholdingReport, reconciliationKeyOf, type TaxReportLine } from "./reports.js"

/** TEST fixtures only, no statutory figures. */
const ID = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`
const VAT = ID(1)
const NONREC = ID(2)
const WHT = ID(3)

const line = (p: Partial<TaxReportLine> & Pick<TaxReportLine, "documentType" | "taxCodeId" | "code" | "behavior" | "baseMinor" | "taxMinor">): TaxReportLine => ({
  documentId: ID(100),
  documentNumber: "DOC-1",
  lineId: ID(200),
  kind: "VAT",
  recoverable: true,
  rateBps: 1000,
  taxDate: "2026-12-01",
  ...p,
})

const lines: TaxReportLine[] = [
  line({ documentType: "SALES_INVOICE", taxCodeId: VAT, code: "TEST-VAT", behavior: "ADDED", baseMinor: "40000", taxMinor: "4000" }),
  line({ documentType: "SALES_INVOICE", taxCodeId: WHT, code: "TEST-WHT", behavior: "WITHHELD", kind: "WITHHOLDING", baseMinor: "20000", taxMinor: "1000" }),
  line({ documentType: "SALES_CREDIT_NOTE", taxCodeId: VAT, code: "TEST-VAT", behavior: "ADDED", baseMinor: "10000", taxMinor: "1000" }),
  line({ documentType: "VENDOR_BILL", taxCodeId: VAT, code: "TEST-VAT", behavior: "ADDED", baseMinor: "30000", taxMinor: "3000" }),
  line({ documentType: "VENDOR_BILL", taxCodeId: NONREC, code: "TEST-NONREC", behavior: "ADDED", baseMinor: "5000", taxMinor: "500", recoverable: false }),
  line({ documentType: "VENDOR_BILL", taxCodeId: WHT, code: "TEST-WHT", behavior: "WITHHELD", kind: "WITHHOLDING", baseMinor: "30000", taxMinor: "600" }),
]

describe("tax reports (pure)", () => {
  it("summarises VAT by side and code, credit notes counting against the period", () => {
    const r = buildVatSummary("2026-12-01", "2026-12-31", lines)
    expect(r.totals).toEqual({
      outputTaxMinor: "3000",
      recoverableInputTaxMinor: "3000",
      nonRecoverableInputTaxMinor: "500",
      netVatPayableMinor: "0",
    })
    expect(r.rows.map((x) => [x.side, x.code, x.taxMinor, x.lineCount])).toEqual([
      ["INPUT", "TEST-NONREC", "500", 1],
      ["INPUT", "TEST-VAT", "3000", 1],
      ["OUTPUT", "TEST-VAT", "3000", 2],
    ])
  })

  it("never lists withheld lines as VAT", () => {
    const r = buildVatSummary("2026-12-01", "2026-12-31", lines)
    expect(r.rows.some((x) => x.code === "TEST-WHT")).toBe(false)
  })

  it("reports withholding from us and by us separately", () => {
    const r = buildWithholdingReport("2026-12-01", "2026-12-31", lines)
    expect(r.totals).toEqual({ withheldFromUsMinor: "1000", withheldByUsMinor: "600" })
    expect(r.rows.map((x) => [x.side, x.withheldMinor, x.documentCount])).toEqual([
      ["INPUT", "600", 1],
      ["OUTPUT", "1000", 1],
    ])
  })

  it("maps lines to the account keys they post to, non-recoverable tax to none", () => {
    expect(reconciliationKeyOf(lines[0]!)).toBe("OUTPUT_TAX")
    expect(reconciliationKeyOf(lines[1]!)).toBe("WITHHOLDING_TAX_RECEIVABLE")
    expect(reconciliationKeyOf(lines[3]!)).toBe("INPUT_TAX")
    expect(reconciliationKeyOf(lines[4]!)).toBeNull()
    expect(reconciliationKeyOf(lines[5]!)).toBe("WITHHOLDING_TAX_PAYABLE")
  })

  it("reconciles tax lines to the journal and shows the difference per key and code", () => {
    const ok = buildReconciliation("2026-12-01", "2026-12-31", lines, [
      { key: "OUTPUT_TAX", minor: "3000" },
      { key: "INPUT_TAX", minor: "3000" },
      { key: "WITHHOLDING_TAX_RECEIVABLE", minor: "1000" },
      { key: "WITHHOLDING_TAX_PAYABLE", minor: "600" },
    ])
    expect(ok.balanced).toBe(true)
    const bad = buildReconciliation("2026-12-01", "2026-12-31", lines, [
      { key: "OUTPUT_TAX", minor: "2900" },
      { key: "INPUT_TAX", minor: "3000" },
      { key: "WITHHOLDING_TAX_RECEIVABLE", minor: "1000" },
    ])
    expect(bad.balanced).toBe(false)
    const out = bad.rows.find((r) => r.key === "OUTPUT_TAX")!
    expect(out.differenceMinor).toBe("100")
    expect(out.codes).toEqual([{ taxCodeId: VAT, code: "TEST-VAT", taxLinesMinor: "3000" }])
    expect(bad.rows.find((r) => r.key === "WITHHOLDING_TAX_PAYABLE")!.differenceMinor).toBe("600")
  })

  it("matches with zero rows", () => {
    expect(buildReconciliation("2026-12-01", "2026-12-31", [], []).balanced).toBe(true)
  })
})
