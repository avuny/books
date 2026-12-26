import { computeLineValueMinor } from "@avuny/contracts"

/**
 * Opening stock reconciliation (import.md section 8): what the file asked for against what the books
 * posted. Pure logic; the service reads the posted side. Read only, nothing here posts or changes stock.
 *
 * Value uses the SAME arithmetic as the posting (`computeLineValueMinor(quantity, cost, exponent)`: entered
 * quantity times entered cost, in the minor units of the organization currency, whose exponent the caller passes
 * in, #2094). A row is compared to its own cost layer, so one rounding step per row is allowed (1 minor unit),
 * never more.
 *
 * Quantity: the posted quantity is in the item's base unit. A row entered in a named unit would need the unit
 * factor, which is not read here, so its quantity is NOT compared and is counted as such. Nothing is
 * reported as matched that was not compared.
 */

export interface FileRow {
  rowNo: number
  /** Id of the posting (the source id the import row recorded). */
  sourceId: string
  quantity: string
  unitId: string | null
  /** Cost exactly as entered. */
  unitCost: string
}

export interface PostedTotals {
  /** Base unit quantity, decimal string. */
  quantity: string
  valueMinor: bigint
}

export const VALUE_TOLERANCE_MINOR = 1n

export type MismatchField = "NOT_POSTED" | "QUANTITY" | "VALUE" | "UNREADABLE_FILE_VALUE"

export interface Mismatch {
  rowNo: number
  field: MismatchField
  expected: string | null
  posted: string | null
}

export interface StockReconciliation {
  status: "MATCH" | "MISMATCH" | "NOTHING_TO_COMPARE"
  rowsChecked: number
  rowsMatched: number
  fileValueMinor: string
  postedValueMinor: string
  /** Rows whose quantity was compared (no unit conversion needed). */
  quantityComparedRows: number
  /** Rows entered in a named unit: value compared, quantity not. */
  quantityNotComparedRows: number
  fileQuantityCompared: string
  postedQuantityCompared: string
  mismatches: Mismatch[]
  /** Mismatches beyond this many are counted but not listed. */
  mismatchesListed: number
  mismatchCount: number
}

const SCALE = 6
const DEC = /^(\d+)(?:\.(\d+))?$/

/** Decimal string to an integer scaled by 10^6, or null when it is not a plain non-negative decimal of at most 6 places. */
export function toScaled(v: string): bigint | null {
  const m = DEC.exec(v.trim())
  if (!m) return null
  const frac = m[2] ?? ""
  if (frac.length > SCALE) return null
  return BigInt(m[1]! + frac.padEnd(SCALE, "0"))
}

export function fromScaled(v: bigint): string {
  const s = v.toString().padStart(SCALE + 1, "0")
  const whole = s.slice(0, -SCALE)
  const frac = s.slice(-SCALE).replace(/0+$/, "")
  return frac ? `${whole}.${frac}` : whole
}

const MAX_LISTED = 100

export function reconcileOpeningStock(
  rows: readonly FileRow[],
  posted: ReadonlyMap<string, PostedTotals>,
  /** Minor unit exponent of the organization currency (2 for EGP/USD, 0 for JPY, 3 for KWD). The file holds major
   * units, so the expected minor value depends on the currency; a constant 0 made the check agree with a posting
   * that stored 100x too little (#2094). */
  currencyExponent: number
): StockReconciliation {
  const mismatches: Mismatch[] = []
  let mismatchCount = 0
  const add = (m: Mismatch) => {
    mismatchCount++
    if (mismatches.length < MAX_LISTED) mismatches.push(m)
  }
  let matched = 0
  let fileValue = 0n
  let postedValue = 0n
  let fileQty = 0n
  let postedQty = 0n
  let qtyCompared = 0
  let qtyNotCompared = 0

  for (const r of rows) {
    const expected = computeLineValueMinor(r.quantity.trim(), r.unitCost.trim(), currencyExponent)
    const p = posted.get(r.sourceId)
    if (expected === null) {
      add({ rowNo: r.rowNo, field: "UNREADABLE_FILE_VALUE", expected: null, posted: p ? p.valueMinor.toString() : null })
      continue
    }
    fileValue += expected
    if (!p) {
      add({ rowNo: r.rowNo, field: "NOT_POSTED", expected: expected.toString(), posted: null })
      continue
    }
    postedValue += p.valueMinor
    let ok = true
    const diff = p.valueMinor > expected ? p.valueMinor - expected : expected - p.valueMinor
    if (diff > VALUE_TOLERANCE_MINOR) {
      ok = false
      add({ rowNo: r.rowNo, field: "VALUE", expected: expected.toString(), posted: p.valueMinor.toString() })
    }
    if (r.unitId) {
      qtyNotCompared++
    } else {
      const fq = toScaled(r.quantity)
      const pq = toScaled(p.quantity)
      qtyCompared++
      if (fq !== null) fileQty += fq
      if (pq !== null) postedQty += pq
      if (fq === null || pq === null || fq !== pq) {
        ok = false
        add({ rowNo: r.rowNo, field: "QUANTITY", expected: fq === null ? r.quantity : fromScaled(fq), posted: pq === null ? p.quantity : fromScaled(pq) })
      }
    }
    if (ok) matched++
  }

  return {
    status: rows.length === 0 ? "NOTHING_TO_COMPARE" : mismatchCount === 0 ? "MATCH" : "MISMATCH",
    rowsChecked: rows.length,
    rowsMatched: matched,
    fileValueMinor: fileValue.toString(),
    postedValueMinor: postedValue.toString(),
    quantityComparedRows: qtyCompared,
    quantityNotComparedRows: qtyNotCompared,
    fileQuantityCompared: fromScaled(fileQty),
    postedQuantityCompared: fromScaled(postedQty),
    mismatches,
    mismatchesListed: mismatches.length,
    mismatchCount,
  }
}
