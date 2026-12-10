/**
 * How the cost of stock leaving the warehouse is calculated.
 * Postgres cannot drop enum values, so only ever append here.
 * LIFO is deliberately absent (not allowed under IFRS).
 */
export const INVENTORY_VALUATION_METHODS = ["fifo", "weighted_average"] as const
export type InventoryValuationMethod = (typeof INVENTORY_VALUATION_METHODS)[number]
export const DEFAULT_INVENTORY_VALUATION_METHOD: InventoryValuationMethod = "fifo"

/**
 * How an item holds its units, chosen at create and then locked (U0, rule R-A):
 *  - "single": one unit, no collection of its own choosing (a hidden one-unit collection backs it);
 *  - "collection": a unit collection the user picked.
 */
export const ITEM_UNIT_MODES = ["single", "collection"] as const
export type ItemUnitMode = (typeof ITEM_UNIT_MODES)[number]

export const ITEM_NAME_MIN_LENGTH = 1
export const ITEM_NAME_MAX_LENGTH = 200 // ck_item_name_len
export const ITEM_DESCRIPTION_MAX_LENGTH = 2000
export const ITEM_SKU_MIN_LENGTH = 1
export const ITEM_SKU_MAX_LENGTH = 100 // ck_item_sku_len
export const ITEM_BARCODE_MIN_LENGTH = 1
export const ITEM_BARCODE_MAX_LENGTH = 64 // ck_item_barcode_len

/* ---------- API-level constants (no database check behind them) ---------- */

export const ITEM_OPENING_STOCK_SOURCE_TYPE = "item_opening" as const

/** Most per-unit price rows one item can carry (one per non-base unit of its collection). */
export const ITEM_UNIT_PRICES_MAX = 50

export const ITEM_SEARCH_MAX_LENGTH = 100
export const ITEM_LIST_DEFAULT_PAGE_SIZE = 20
export const ITEM_LIST_MAX_PAGE_SIZE = 100

export const ITEM_AUDIT_EVENTS = {
  CREATED: "item.created",
  UPDATED: "item.updated",
  DELETED: "item.deleted",
  /** Rule R-B: an item's units were migrated (previewed, then confirmed). */
  UNIT_MIGRATED: "item.unit_migrated",
} as const

export type ItemAuditEvent =
  (typeof ITEM_AUDIT_EVENTS)[keyof typeof ITEM_AUDIT_EVENTS]

/** How long a unit-migration preview stays valid (rule R-B: the user confirms what they were shown). */
export const ITEM_UNIT_MIGRATION_PREVIEW_TTL_MINUTES = 15
