import { createHash } from "node:crypto"
import { batchNumberKey } from "@avuny/contracts"
import { ItemErrorCode as Err } from "./item.errors.js"
import type { OpeningStockViolation } from "./item-opening-stock.rules.js"

/**
 * One row of "opening stock for an existing item": one batch of one item at one location, as of a date.
 * The cost is per entered unit in major units (as in item opening stock), never defaulted.
 */
export interface ExistingOpeningRow {
  itemId: string
  locationId: string
  quantity: string
  unitId?: string | null
  cost?: string | null
  batchNumber?: string | null
  manufacturedOn?: string | null
  expiresOn?: string | null
  asOf?: string | null
  importJobId: string
}

const DATE = /^\d{4}-\d{2}-\d{2}$/

/**
 * Pure checks before anything is read or written. The batch number is required: it is part of the
 * idempotency key, and a generated number would differ on a retry.
 */
export function checkExistingOpeningRow(
  row: ExistingOpeningRow,
  item: { isInventoryTracked: boolean; isExpiryTracked: boolean }
): OpeningStockViolation | null {
  if (!item.isInventoryTracked) {
    return { error: Err.ITEM_OPENING_STOCK_NOT_TRACKED, msg: "Opening stock needs an inventory-tracked item" }
  }
  if (!row.importJobId) return { error: Err.ITEM_OPENING_STOCK_FAILED, msg: "Opening stock import needs an import job" }
  if (!row.asOf || !DATE.test(row.asOf)) {
    return { error: Err.ITEM_OPENING_STOCK_FAILED, msg: "The as-of date is required (YYYY-MM-DD)" }
  }
  if (!row.batchNumber?.trim()) {
    return { error: Err.ITEM_OPENING_STOCK_BATCH_REQUIRED, msg: "The batch number is required" }
  }
  if (row.cost === undefined || row.cost === null || String(row.cost).trim() === "") {
    return { error: Err.ITEM_OPENING_STOCK_FAILED, msg: "The unit cost is required (0 is allowed)" }
  }
  if (item.isExpiryTracked && !row.expiresOn && !row.manufacturedOn) {
    return { error: Err.ITEM_EXPIRY_DATE_REQUIRED, msg: "An expiry-tracked item needs an expiry or a manufacture date" }
  }
  return null
}

/**
 * Stable source id of the posting: the same import job, item, location, batch and amounts always give
 * the same id, so a retry finds its earlier posting (unique per org + source type + source id) and posts nothing.
 */
export function existingOpeningSourceId(row: ExistingOpeningRow): string {
  const h = createHash("sha256")
    .update(
      [
        row.importJobId,
        row.itemId,
        row.locationId,
        batchNumberKey(row.batchNumber ?? ""),
        row.asOf ?? "",
        row.quantity.trim(),
        row.unitId ?? "",
        String(row.cost ?? "").trim(),
      ].join("|")
    )
    .digest("hex")
  const hex = h.slice(0, 32).split("")
  hex[12] = "5"
  hex[16] = "89ab"[parseInt(hex[16]!, 16) % 4]!
  const s = hex.join("")
  return `${s.slice(0, 8)}-${s.slice(8, 12)}-${s.slice(12, 16)}-${s.slice(16, 20)}-${s.slice(20, 32)}`
}
