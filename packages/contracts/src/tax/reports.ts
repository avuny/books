import { z } from "@avuny/zod"
import { TAX_BEHAVIORS, TAX_CODE_KINDS, TAX_DATE_PATTERN, type TaxDocumentType } from "./constants.js"

/**
 * Tax reports (T7, docs/modules/tax/SPEC.md section 9). They read `tax_lines` of posted documents only and are
 * built by the pure functions below, so the server and the tests share one definition. Money is a decimal string of
 * minor units, sums are bigint (T2).
 */

const dateString = z.string().regex(new RegExp(TAX_DATE_PATTERN), "Expected YYYY-MM-DD")
const minorUnits = z.string().regex(/^-?\d+$/, "Expected an integer string of minor units")

export const TAX_REPORT_LINES_DEFAULT_LIMIT = 1000
export const TAX_REPORT_LINES_MAX_LIMIT = 5000

export const TaxReportPeriodQuerySchema = z
  .object({ from: dateString, to: dateString })
  .refine((v) => v.from <= v.to, { message: "from must be on or before to", path: ["to"] })
export type TaxReportPeriodQuery = z.infer<typeof TaxReportPeriodQuerySchema>

export const TaxReportLinesQuerySchema = z
  .object({
    from: dateString,
    to: dateString,
    limit: z.coerce.number().int().min(1).max(TAX_REPORT_LINES_MAX_LIMIT).default(TAX_REPORT_LINES_DEFAULT_LIMIT),
  })
  .refine((v) => v.from <= v.to, { message: "from must be on or before to", path: ["to"] })
export type TaxReportLinesQuery = z.infer<typeof TaxReportLinesQuerySchema>

/** Which side of the ledger a document type sits on. Sales documents collect tax, purchasing ones pay it. */
export type TaxReportSide = "OUTPUT" | "INPUT"
export const TaxReportSideSchema = z.enum(["OUTPUT", "INPUT"])

const OUTPUT_TYPES: readonly TaxDocumentType[] = ["SALES_ORDER", "SALES_INVOICE", "SALES_CREDIT_NOTE"]
const CREDIT_TYPES: readonly TaxDocumentType[] = ["SALES_CREDIT_NOTE", "SUPPLIER_CREDIT_NOTE"]

export const taxReportSide = (documentType: TaxDocumentType): TaxReportSide =>
  OUTPUT_TYPES.includes(documentType) ? "OUTPUT" : "INPUT"

/** A credit note reverses its original snapshot (T9), so its amounts count against the period. */
export const taxReportSign = (documentType: TaxDocumentType): 1n | -1n => (CREDIT_TYPES.includes(documentType) ? -1n : 1n)

/** One snapshot line of a posted document, with its code and document number. The input of every report. */
export const TaxReportLineSchema = z.object({
  documentType: z.string(),
  documentId: z.string().uuid(),
  documentNumber: z.string(),
  lineId: z.string().uuid(),
  taxCodeId: z.string().uuid(),
  code: z.string(),
  kind: z.enum(TAX_CODE_KINDS),
  behavior: z.enum(TAX_BEHAVIORS),
  recoverable: z.boolean(),
  rateBps: z.number().int(),
  baseMinor: minorUnits,
  taxMinor: minorUnits,
  taxDate: dateString,
})
export type TaxReportLine = z.infer<typeof TaxReportLineSchema>

export const TaxLinesReportSchema = z.object({
  from: dateString,
  to: dateString,
  truncated: z.boolean(),
  lines: z.array(TaxReportLineSchema),
})
export type TaxLinesReport = z.infer<typeof TaxLinesReportSchema>

/* ---------- VAT summary ---------- */

export const VatSummaryRowSchema = z.object({
  side: TaxReportSideSchema,
  taxCodeId: z.string().uuid(),
  code: z.string(),
  kind: z.enum(TAX_CODE_KINDS),
  behavior: z.enum(TAX_BEHAVIORS),
  recoverable: z.boolean(),
  baseMinor: minorUnits,
  taxMinor: minorUnits,
  lineCount: z.number().int(),
})
export type VatSummaryRow = z.infer<typeof VatSummaryRowSchema>

export const VatSummaryReportSchema = z.object({
  from: dateString,
  to: dateString,
  rows: z.array(VatSummaryRowSchema),
  /** Totals over codes of kind VAT only. Other kinds (table, stamp) are listed in rows, never netted against VAT. */
  totals: z.object({
    outputTaxMinor: minorUnits,
    recoverableInputTaxMinor: minorUnits,
    nonRecoverableInputTaxMinor: minorUnits,
    netVatPayableMinor: minorUnits,
  }),
})
export type VatSummaryReport = z.infer<typeof VatSummaryReportSchema>

type Acc = { row: Omit<VatSummaryRow, "baseMinor" | "taxMinor">; base: bigint; tax: bigint }

/** Lines with behavior WITHHELD are not VAT, they go to the withholding report. */
export function buildVatSummary(from: string, to: string, lines: readonly TaxReportLine[]): VatSummaryReport {
  const groups = new Map<string, Acc>()
  let output = 0n
  let inputRecoverable = 0n
  let inputNonRecoverable = 0n
  for (const l of lines) {
    if (l.behavior === "WITHHELD") continue
    const type = l.documentType as TaxDocumentType
    const side = taxReportSide(type)
    const sign = taxReportSign(type)
    const base = BigInt(l.baseMinor) * sign
    const tax = BigInt(l.taxMinor) * sign
    const key = `${side}|${l.taxCodeId}`
    const acc = groups.get(key) ?? {
      row: { side, taxCodeId: l.taxCodeId, code: l.code, kind: l.kind, behavior: l.behavior, recoverable: l.recoverable, lineCount: 0 },
      base: 0n,
      tax: 0n,
    }
    acc.base += base
    acc.tax += tax
    acc.row.lineCount += 1
    groups.set(key, acc)
    if (l.kind === "VAT") {
      if (side === "OUTPUT") output += tax
      else if (l.recoverable) inputRecoverable += tax
      else inputNonRecoverable += tax
    }
  }
  const rows = [...groups.values()]
    .map((a) => ({ ...a.row, baseMinor: String(a.base), taxMinor: String(a.tax) }))
    .sort((a, b) => a.side.localeCompare(b.side) || a.code.localeCompare(b.code))
  return {
    from,
    to,
    rows,
    totals: {
      outputTaxMinor: String(output),
      recoverableInputTaxMinor: String(inputRecoverable),
      nonRecoverableInputTaxMinor: String(inputNonRecoverable),
      netVatPayableMinor: String(output - inputRecoverable),
    },
  }
}

/* ---------- withholding ---------- */

export const WithholdingRowSchema = z.object({
  /** OUTPUT: withheld from us by customers (a receivable). INPUT: withheld by us from vendors (a payable). */
  side: TaxReportSideSchema,
  taxCodeId: z.string().uuid(),
  code: z.string(),
  baseMinor: minorUnits,
  withheldMinor: minorUnits,
  documentCount: z.number().int(),
})
export type WithholdingRow = z.infer<typeof WithholdingRowSchema>

export const WithholdingReportSchema = z.object({
  from: dateString,
  to: dateString,
  rows: z.array(WithholdingRowSchema),
  totals: z.object({
    withheldFromUsMinor: minorUnits,
    withheldByUsMinor: minorUnits,
  }),
})
export type WithholdingReport = z.infer<typeof WithholdingReportSchema>

export function buildWithholdingReport(from: string, to: string, lines: readonly TaxReportLine[]): WithholdingReport {
  const groups = new Map<string, { row: Pick<WithholdingRow, "side" | "taxCodeId" | "code">; base: bigint; tax: bigint; docs: Set<string> }>()
  let fromUs = 0n
  let byUs = 0n
  for (const l of lines) {
    if (l.behavior !== "WITHHELD") continue
    const type = l.documentType as TaxDocumentType
    const side = taxReportSide(type)
    const sign = taxReportSign(type)
    const tax = BigInt(l.taxMinor) * sign
    const key = `${side}|${l.taxCodeId}`
    const g = groups.get(key) ?? { row: { side, taxCodeId: l.taxCodeId, code: l.code }, base: 0n, tax: 0n, docs: new Set<string>() }
    g.base += BigInt(l.baseMinor) * sign
    g.tax += tax
    g.docs.add(l.documentId)
    groups.set(key, g)
    if (side === "OUTPUT") fromUs += tax
    else byUs += tax
  }
  const rows = [...groups.values()]
    .map((g) => ({ ...g.row, baseMinor: String(g.base), withheldMinor: String(g.tax), documentCount: g.docs.size }))
    .sort((a, b) => a.side.localeCompare(b.side) || a.code.localeCompare(b.code))
  return { from, to, rows, totals: { withheldFromUsMinor: String(fromUs), withheldByUsMinor: String(byUs) } }
}

/* ---------- reconciliation (X5) ---------- */

export const TAX_RECONCILIATION_KEYS = ["OUTPUT_TAX", "INPUT_TAX", "WITHHOLDING_TAX_RECEIVABLE", "WITHHOLDING_TAX_PAYABLE"] as const
export type TaxReconciliationKey = (typeof TAX_RECONCILIATION_KEYS)[number]

/** Key of the account a snapshot line posts to. Non-recoverable tax posts into cost (T10), so it has no tax key. */
export function reconciliationKeyOf(l: Pick<TaxReportLine, "documentType" | "behavior" | "recoverable">): TaxReconciliationKey | null {
  const side = taxReportSide(l.documentType as TaxDocumentType)
  if (l.behavior === "WITHHELD") return side === "OUTPUT" ? "WITHHOLDING_TAX_RECEIVABLE" : "WITHHOLDING_TAX_PAYABLE"
  if (side === "OUTPUT") return "OUTPUT_TAX"
  return l.recoverable ? "INPUT_TAX" : null
}

/** Net journal amount of one tax key over the journal entries of the reported documents, in the account's natural sign. */
export const TaxJournalTotalSchema = z.object({ key: z.enum(TAX_RECONCILIATION_KEYS), minor: minorUnits })
export type TaxJournalTotal = z.infer<typeof TaxJournalTotalSchema>

export const TaxReconciliationRowSchema = z.object({
  key: z.enum(TAX_RECONCILIATION_KEYS),
  taxLinesMinor: minorUnits,
  journalMinor: minorUnits,
  differenceMinor: minorUnits,
  matches: z.boolean(),
  /** Tax lines by code behind this key, so a difference can be traced to a code. */
  codes: z.array(z.object({ taxCodeId: z.string().uuid(), code: z.string(), taxLinesMinor: minorUnits })),
})
export type TaxReconciliationRow = z.infer<typeof TaxReconciliationRowSchema>

export const TaxReconciliationReportSchema = z.object({
  from: dateString,
  to: dateString,
  rows: z.array(TaxReconciliationRowSchema),
  balanced: z.boolean(),
})
export type TaxReconciliationReport = z.infer<typeof TaxReconciliationReportSchema>

export function buildReconciliation(
  from: string,
  to: string,
  lines: readonly TaxReportLine[],
  journal: readonly TaxJournalTotal[]
): TaxReconciliationReport {
  const rows: TaxReconciliationRow[] = TAX_RECONCILIATION_KEYS.map((key) => {
    let total = 0n
    const byCode = new Map<string, { code: string; minor: bigint }>()
    for (const l of lines) {
      if (reconciliationKeyOf(l) !== key) continue
      const minor = BigInt(l.taxMinor) * taxReportSign(l.documentType as TaxDocumentType)
      total += minor
      const c = byCode.get(l.taxCodeId) ?? { code: l.code, minor: 0n }
      c.minor += minor
      byCode.set(l.taxCodeId, c)
    }
    const journalMinor = journal.filter((j) => j.key === key).reduce((t, j) => t + BigInt(j.minor), 0n)
    return {
      key,
      taxLinesMinor: String(total),
      journalMinor: String(journalMinor),
      differenceMinor: String(total - journalMinor),
      matches: total === journalMinor,
      codes: [...byCode.entries()]
        .map(([taxCodeId, c]) => ({ taxCodeId, code: c.code, taxLinesMinor: String(c.minor) }))
        .sort((a, b) => a.code.localeCompare(b.code)),
    }
  })
  return { from, to, rows, balanced: rows.every((r) => r.matches) }
}

/* ---------- posted sales returns with no credit note (#2164, option C) ---------- */

/**
 * A posted sales return with no POSTED credit note against it. Money (revenue, tax, receivable) stays with the
 * credit note, so such a return has left its output tax where the invoice put it (#2164). This report lists those
 * returns and counts them. It deliberately reports no amount: computing the unreversed tax needs an allocation
 * rule between return lines and the invoice's tax snapshot, and that is a policy decision, not a report fact.
 *
 * "No POSTED credit note" is narrower on purpose than the sales-return module's live-note check, which counts any
 * note that is not REVERSED: a DRAFT note has reversed no tax yet, so it does not clear a return here.
 */
export const ReturnsWithoutCreditNoteRowSchema = z.object({
  salesReturnId: z.string().uuid(),
  number: z.string(),
  returnDate: dateString,
  postedAt: z.string().nullable(),
  customerName: z.string().nullable(),
  partyId: z.string().uuid(),
})
export type ReturnsWithoutCreditNoteRow = z.infer<typeof ReturnsWithoutCreditNoteRowSchema>

export const ReturnsWithoutCreditNoteQuerySchema = z
  .object({
    from: dateString,
    to: dateString,
    limit: z.coerce.number().int().min(1).max(TAX_REPORT_LINES_MAX_LIMIT).default(TAX_REPORT_LINES_DEFAULT_LIMIT),
  })
  .refine((v) => v.from <= v.to, { message: "from must be on or before to", path: ["to"] })
export type ReturnsWithoutCreditNoteQuery = z.infer<typeof ReturnsWithoutCreditNoteQuerySchema>

export const ReturnsWithoutCreditNoteReportSchema = z.object({
  from: dateString,
  to: dateString,
  /** Posted returns in the period with no POSTED credit note, counted over the whole period, not only over rows. */
  count: z.number().int(),
  truncated: z.boolean(),
  rows: z.array(ReturnsWithoutCreditNoteRowSchema),
})
export type ReturnsWithoutCreditNoteReport = z.infer<typeof ReturnsWithoutCreditNoteReportSchema>
