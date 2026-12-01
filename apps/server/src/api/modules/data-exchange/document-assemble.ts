import { splitOrderRow } from "./descriptors/orders.js"

export const ORDER_MAX_LINES = 500

export interface DocumentRow {
  rowNo: number
  action: string | null
  input: Record<string, unknown>
}

export interface DocumentDefaults {
  /** Warehouse used when the file gives none (the organization default). */
  defaultWarehouseId?: string | null
  /** Item id to its base unit id. */
  itemUnits: ReadonlyMap<string, string>
  /** Warehouse id to the single stockable location, or null when there is none or several. */
  singleLocation: ReadonlyMap<string, string | null>
}

export type Assembled =
  | { ok: true; input: Record<string, unknown>; expectedTotal: bigint | null; lineCount: number }
  | { ok: false; code: string; message: string }

const HEADER_FIELDS = ["partyId", "orderDate", "deliveryDate", "warehouseId", "paymentTermId", "reference", "notes"] as const
const same = (a: unknown, b: unknown) => (a == null || a === "" ? "" : String(a).trim()) === (b == null || b === "" ? "" : String(b).trim())

/**
 * Builds the create input of one document from its rows. A document is all or nothing: one invalid
 * row stops the whole document, and the header must agree on every row.
 */
export function assembleDocument(kind: "sales" | "purchase", rows: readonly DocumentRow[], d: DocumentDefaults): Assembled {
  const ordered = [...rows].sort((a, b) => a.rowNo - b.rowNo)
  const bad = ordered.filter((r) => r.action === "REJECT").map((r) => r.rowNo)
  if (bad.length > 0) {
    return { ok: false, code: "IMPORT_GROUP_INVALID", message: `Rows ${bad.join(", ")} of this document have errors, so no part of it was created` }
  }
  if (ordered.length === 0) return { ok: false, code: "IMPORT_GROUP_INVALID", message: "The document has no rows" }
  if (ordered.length > ORDER_MAX_LINES) {
    return { ok: false, code: "IMPORT_GROUP_INVALID", message: `A document can have at most ${ORDER_MAX_LINES} lines` }
  }
  const lead = ordered[0]!.input
  for (const r of ordered.slice(1)) {
    for (const f of HEADER_FIELDS) {
      // A later row may leave a header cell empty; it may not disagree.
      if (r.input[f] != null && r.input[f] !== "" && !same(lead[f], r.input[f])) {
        return { ok: false, code: "IMPORT_GROUP_HEADER_MISMATCH", message: `Row ${r.rowNo} has a different ${f} than the first row of the document` }
      }
    }
  }
  const warehouseId = (lead.warehouseId as string | undefined) || d.defaultWarehouseId || null
  const lines: Record<string, unknown>[] = []
  for (const r of ordered) {
    const itemId = String(r.input.itemId ?? "")
    const unitId = (r.input.unitId as string | undefined) || d.itemUnits.get(itemId)
    if (!unitId) return { ok: false, code: "IMPORT_GROUP_INVALID", message: `Row ${r.rowNo}: the item has no unit` }
    let locationId = r.input.locationId as string | undefined
    if (!locationId) {
      if (!warehouseId) return { ok: false, code: "IMPORT_GROUP_INVALID", message: `Row ${r.rowNo}: no warehouse to take a location from; map a warehouse or a location` }
      locationId = d.singleLocation.get(warehouseId) ?? undefined
      if (!locationId) {
        return { ok: false, code: "IMPORT_GROUP_INVALID", message: `Row ${r.rowNo}: the warehouse has no single stockable location; map a location column` }
      }
    }
    lines.push(splitOrderRow(kind, r.input, { unitId, locationId }).line)
  }
  const header = splitOrderRow(kind, lead).header
  if (warehouseId && header.warehouseId == null) header.warehouseId = warehouseId
  const totals = ordered.map((r) => r.input.documentTotal).find((v) => v != null && v !== "")
  return { ok: true, input: { ...header, lines }, expectedTotal: totals == null ? null : BigInt(String(totals).trim()), lineCount: ordered.length }
}

/** The file total is a check, never an input. The create service computes the real total. */
export function totalMismatch(expected: bigint | null, actual: string, lineCount: number) {
  if (expected === null) return null
  const diff = expected - BigInt(actual)
  const abs = diff < 0n ? -diff : diff
  return abs > BigInt(lineCount) ? { code: "IMPORT_TOTAL_MISMATCH", params: { expected: expected.toString(), actual } } : null
}

/**
 * A journal draft: lines of one date and description. Debits must equal credits (the posting step
 * checks again, and the period must be open at post time). Never posted by import.
 */
export function assembleJournal(rows: readonly DocumentRow[]): Assembled {
  const ordered = [...rows].sort((a, b) => a.rowNo - b.rowNo)
  const bad = ordered.filter((r) => r.action === "REJECT").map((r) => r.rowNo)
  if (bad.length > 0) {
    return { ok: false, code: "IMPORT_GROUP_INVALID", message: `Rows ${bad.join(", ")} of this entry have errors, so no part of it was created` }
  }
  if (ordered.length < 2) return { ok: false, code: "IMPORT_GROUP_INVALID", message: "A journal entry needs at least two lines" }
  if (ordered.length > 500) return { ok: false, code: "IMPORT_GROUP_INVALID", message: "A journal entry can have at most 500 lines" }
  const lead = ordered[0]!.input
  for (const r of ordered.slice(1)) {
    for (const f of ["date", "description"] as const) {
      if (r.input[f] != null && r.input[f] !== "" && !same(lead[f], r.input[f])) {
        return { ok: false, code: "IMPORT_GROUP_HEADER_MISMATCH", message: `Row ${r.rowNo} has a different ${f} than the first row of the entry` }
      }
    }
  }
  let debit = 0n
  let credit = 0n
  const lines = ordered.map((r) => {
    const d = String(r.input.debit ?? "0").trim() || "0"
    const c = String(r.input.credit ?? "0").trim() || "0"
    debit += BigInt(d)
    credit += BigInt(c)
    const line: Record<string, unknown> = { accountId: r.input.accountId, debit: d, credit: c }
    const desc = typeof r.input.lineDescription === "string" ? r.input.lineDescription.trim() : ""
    if (desc) line.description = desc
    return line
  })
  if (debit !== credit) {
    return { ok: false, code: "IMPORT_GROUP_UNBALANCED", message: `Debits (${debit}) do not equal credits (${credit})` }
  }
  const input: Record<string, unknown> = { date: String(lead.date).trim(), lines }
  const description = typeof lead.description === "string" ? lead.description.trim() : ""
  if (description) input.description = description
  return { ok: true, input, expectedTotal: null, lineCount: ordered.length }
}

/**
 * A stock adjustment draft: count lines of one date, warehouse and reason. The cost comes from the
 * file only when the user typed it; this function never invents one and never sets a snapshot
 * token or a proposed cost. Confirm is never called by import.
 */
export function assembleAdjustment(rows: readonly DocumentRow[]): Assembled {
  const ordered = [...rows].sort((a, b) => a.rowNo - b.rowNo)
  const bad = ordered.filter((r) => r.action === "REJECT").map((r) => r.rowNo)
  if (bad.length > 0) {
    return { ok: false, code: "IMPORT_GROUP_INVALID", message: `Rows ${bad.join(", ")} of this adjustment have errors, so no part of it was created` }
  }
  if (ordered.length === 0) return { ok: false, code: "IMPORT_GROUP_INVALID", message: "An adjustment needs at least one line" }
  const lead = ordered[0]!.input
  for (const r of ordered.slice(1)) {
    for (const f of ["date", "warehouseId", "reasonId", "description", "referenceNumber"] as const) {
      if (r.input[f] != null && r.input[f] !== "" && !same(lead[f], r.input[f])) {
        return { ok: false, code: "IMPORT_GROUP_HEADER_MISMATCH", message: `Row ${r.rowNo} has a different ${f} than the first row of the adjustment` }
      }
    }
  }
  const seen = new Set<string>()
  const lines: Record<string, unknown>[] = []
  for (const r of ordered) {
    const dim = `${r.input.itemId}:${r.input.locationId}`
    if (seen.has(dim)) return { ok: false, code: "IMPORT_GROUP_INVALID", message: `Row ${r.rowNo} repeats an item and location of this adjustment` }
    seen.add(dim)
    const line: Record<string, unknown> = {
      itemId: r.input.itemId,
      locationId: r.input.locationId,
      unitId: r.input.unitId,
      countedQuantity: String(r.input.countedQuantity).trim(),
    }
    const cost = r.input.unitCost == null ? "" : String(r.input.unitCost).trim()
    if (cost) line.unitCost = cost
    if (cost && r.input.zeroCostReason) line.zeroCostReason = r.input.zeroCostReason
    const notes = typeof r.input.notes === "string" ? r.input.notes.trim() : ""
    if (notes) line.notes = notes
    lines.push(line)
  }
  const input: Record<string, unknown> = {
    date: String(lead.date).trim(),
    warehouseId: lead.warehouseId,
    reasonId: lead.reasonId,
    lines,
  }
  for (const f of ["description", "referenceNumber"] as const) {
    const v = typeof lead[f] === "string" ? (lead[f] as string).trim() : ""
    if (v) input[f] = v
  }
  return { ok: true, input, expectedTotal: null, lineCount: lines.length }
}
