/** Sales return constants: goods a customer sends back against a posted sales delivery. */

export const SALES_RETURN_STATUSES = ["DRAFT", "POSTED", "REVERSED"] as const
export type SalesReturnStatus = (typeof SALES_RETURN_STATUSES)[number]

/**
 * RESTOCK: the goods go back into a stockable location. WRITE_OFF: they are unusable, the cost is
 * expensed and no quantity moves (SPEC R8, R10).
 */
export const SALES_RETURN_CONDITIONS = ["RESTOCK", "WRITE_OFF"] as const
export type SalesReturnCondition = (typeof SALES_RETURN_CONDITIONS)[number]

export const SALES_RETURN_REASON_CODES = [
  "DEFECTIVE",
  "WRONG_ITEM",
  "NOT_NEEDED",
  "DAMAGED_IN_TRANSIT",
  "OTHER",
] as const
export type SalesReturnReasonCode = (typeof SALES_RETURN_REASON_CODES)[number]

export const SALES_RETURN_NUMBER_PREFIX = "SR-"
export const SALES_RETURN_NUMBER_PAD = 6
export const SALES_RETURN_NUMBER_REGEX = /^SR-[0-9]{6,}$/ // ck_sales_return_number_fmt

export const SALES_RETURN_REASON_MAX_LENGTH = 500 // ck_sales_return_text_len
export const SALES_RETURN_NOTES_MAX_LENGTH = 1000 // ck_sales_return_text_len
export const SALES_RETURN_MAX_LINES = 500

/**
 * The list page cap. Bot-001's review of #802 asked for one before the web list screen is built: the
 * endpoint returned every return with all of its lines, one detail query per head.
 */
export const SALES_RETURN_LIST_DEFAULT_PAGE_SIZE = 50
export const SALES_RETURN_LIST_MAX_PAGE_SIZE = 200

/** Stock movement source type of a posted return (SPEC R18). */
export const SALES_RETURN_SOURCE_TYPE = "sales_return"

export const SALES_RETURN_AUDIT_EVENTS = {
  CREATED: "sales_return.created",
  UPDATED: "sales_return.updated",
  DELETED: "sales_return.deleted",
  POSTED: "sales_return.posted",
  REVERSED: "sales_return.reversed",
} as const
