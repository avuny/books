import { computeLineValueMinor, rollupReconciliation, type ReconciliationCheck, type ReconciliationState } from "@avuny/contracts"
import { fromScaled, toScaled, VALUE_TOLERANCE_MINOR } from "./stock-reconciliation.js"

/**
 * Opening stock verification (reusable reconciliation, first subject kind). Pure: it compares what an import row
 * asked for with what the stock side and the journal hold, per item and warehouse. It reads nothing and changes
 * nothing, and never reverses or deletes a posting: a difference is a line to investigate.
 *
 * Value uses the same arithmetic as the posting (`computeLineValueMinor(quantity, cost, exponent)`), with the
 * exponent of the organization currency passed in by the caller (#2094). A constant 0 here would reproduce the
 * posting's own mistake and report agreement while the ledger stayed 100x small. The ledger is compared with the
 * value the STOCK side recorded (the cost layer), exactly (no tolerance): the journal and the stock must agree
 * with each other.
 */

export interface VerifyRow {
  rowNo: number
  /** Id of the posting (the source id the import row recorded). */
  sourceId: string
  itemId: string | null
  locationId: string | null
  quantity: string
  unitId: string | null
  /** Cost exactly as stored on the row. */
  unitCost: string
}

export interface PostedStockLine {
  itemId: string
  locationId: string
  warehouseId: string | null
  /** Base unit quantity, decimal string. */
  quantity: string
  valueMinor: bigint
}

export interface PostedJournal {
  status: "DRAFT" | "POSTED" | "REVERSED"
  totalDebit: bigint
  totalCredit: bigint
  /** Debit and credit on the accounts mapped to INVENTORY_ASSET and OPENING_BALANCE_EQUITY. Null when no mapping exists. */
  inventoryDebit: bigint | null
  equityCredit: bigint | null
}

export interface PostedOpening {
  /** Stock side: absent when the posting does not exist (or was reversed). */
  stock: { lines: PostedStockLine[] } | null
  /** Journal entry of the posting, absent when there is none. */
  journal: PostedJournal | null
}

export interface VerifyLine {
  check: ReconciliationCheck
  state: ReconciliationState
  rowNo: number
  itemId: string | null
  warehouseId: string | null
  locationId: string | null
  expected: string | null
  posted: string | null
  reason: string | null
}

const sum = (xs: readonly bigint[]) => xs.reduce((a, b) => a + b, 0n)

export function verifyOpeningStock(
  rows: readonly VerifyRow[],
  posted: ReadonlyMap<string, PostedOpening>,
  /** Minor unit exponent of the organization currency (2 for EGP/USD, 0 for JPY, 3 for KWD). */
  currencyExponent: number
): VerifyLine[] {
  const out: VerifyLine[] = []
  for (const r of rows) {
    const p = posted.get(r.sourceId)
    const stockLines = p?.stock?.lines ?? []
    const first = stockLines[0]
    const where = {
      rowNo: r.rowNo,
      itemId: first?.itemId ?? r.itemId,
      warehouseId: first?.warehouseId ?? null,
      locationId: first?.locationId ?? r.locationId,
    }
    const line = (check: ReconciliationCheck, state: ReconciliationState, expected: string | null, postedV: string | null, reason: string | null) =>
      out.push({ check, state, ...where, expected, posted: postedV, reason })

    const expectedValue = computeLineValueMinor(r.quantity.trim(), r.unitCost.trim(), currencyExponent)
    if (!p?.stock) {
      line("QUANTITY", "MISMATCH", r.unitId ? null : r.quantity.trim(), null, "NOT_POSTED")
      line("VALUE", "MISMATCH", expectedValue?.toString() ?? null, null, "NOT_POSTED")
      line("LEDGER", "NOT_VERIFIED", null, null, "NO_STOCK_POSTING")
      continue
    }

    const targetDiffers = (r.itemId !== null && stockLines.some((l) => l.itemId !== r.itemId)) || (r.locationId !== null && stockLines.some((l) => l.locationId !== r.locationId))
    const postedQty = stockLines.reduce((a, l) => a + (toScaled(l.quantity) ?? 0n), 0n)
    const postedValue = sum(stockLines.map((l) => l.valueMinor))

    // Quantity: only comparable in the base unit. A row in another unit is NOT_VERIFIED, never passed.
    const fileQty = toScaled(r.quantity)
    if (targetDiffers) line("QUANTITY", "MISMATCH", r.unitId ? null : r.quantity.trim(), fromScaled(postedQty), "ITEM_OR_LOCATION_DIFFERS")
    else if (r.unitId) line("QUANTITY", "NOT_VERIFIED", null, fromScaled(postedQty), "UNIT_NOT_CONVERTED")
    else if (fileQty === null) line("QUANTITY", "NOT_VERIFIED", r.quantity.trim(), fromScaled(postedQty), "UNREADABLE_FILE_VALUE")
    else line("QUANTITY", fileQty === postedQty ? "PASSED" : "MISMATCH", fromScaled(fileQty), fromScaled(postedQty), fileQty === postedQty ? null : "QUANTITY_DIFFERS")

    // Value: file quantity x cost against the cost layer value, one minor unit of rounding allowed.
    if (expectedValue === null) line("VALUE", "NOT_VERIFIED", null, postedValue.toString(), "UNREADABLE_FILE_VALUE")
    else {
      const diff = postedValue > expectedValue ? postedValue - expectedValue : expectedValue - postedValue
      line("VALUE", diff <= VALUE_TOLERANCE_MINOR ? "PASSED" : "MISMATCH", expectedValue.toString(), postedValue.toString(), diff <= VALUE_TOLERANCE_MINOR ? null : "VALUE_DIFFERS")
    }

    // Ledger: the journal entry must book exactly the value the stock side recorded.
    const j = p.journal
    const v = postedValue.toString()
    if (!j) {
      if (postedValue === 0n) line("LEDGER", "PASSED", "0", "0", null)
      else line("LEDGER", "MISMATCH", v, null, "JOURNAL_MISSING")
    } else if (j.status === "REVERSED") line("LEDGER", "MISMATCH", v, "0", "JOURNAL_REVERSED")
    else if (j.status !== "POSTED") line("LEDGER", "NOT_VERIFIED", v, j.totalDebit.toString(), "JOURNAL_NOT_POSTED")
    else if (j.totalDebit !== postedValue || j.totalCredit !== postedValue) line("LEDGER", "MISMATCH", v, j.totalDebit.toString(), "JOURNAL_AMOUNT_DIFFERS")
    else if (j.inventoryDebit === null || j.equityCredit === null) line("LEDGER", "NOT_VERIFIED", v, j.totalDebit.toString(), "ACCOUNT_MAPPING_MISSING")
    else if (j.inventoryDebit !== postedValue || j.equityCredit !== postedValue) line("LEDGER", "NOT_VERIFIED", v, j.inventoryDebit.toString(), "ACCOUNT_DIFFERS_FROM_MAPPING")
    else line("LEDGER", "PASSED", v, j.totalDebit.toString(), null)
  }
  return out
}

export const summarize = (lines: readonly VerifyLine[]) => ({
  status: rollupReconciliation(lines.map((l) => l.state)),
  passed: lines.filter((l) => l.state === "PASSED").length,
  mismatch: lines.filter((l) => l.state === "MISMATCH").length,
  notVerified: lines.filter((l) => l.state === "NOT_VERIFIED").length,
})
