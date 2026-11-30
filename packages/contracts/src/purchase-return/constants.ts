/** Purchase return constants: goods sent back to the supplier against a posted purchase receipt. */

export const PURCHASE_RETURN_STATUSES = ["DRAFT", "POSTED", "REVERSED"] as const
export type PurchaseReturnStatus = (typeof PURCHASE_RETURN_STATUSES)[number]

/**
 * Which part of the receipt line the returned goods come from (spec PR14 to PR16).
 * UNBILLED: quantity no posted vendor bill covers yet. BILLED: quantity a posted vendor bill already covers.
 * A line never mixes the two; the user adds two lines instead.
 */
export const PURCHASE_RETURN_AGAINST = ["UNBILLED", "BILLED"] as const
export type PurchaseReturnAgainst = (typeof PURCHASE_RETURN_AGAINST)[number]

export const PURCHASE_RETURN_NUMBER_PREFIX = "PRT-"
export const PURCHASE_RETURN_NUMBER_PAD = 6
export const PURCHASE_RETURN_NUMBER_REGEX = /^PRT-[0-9]{6,}$/ // ck_purchase_return_number_fmt

export const PURCHASE_RETURN_REASON_MAX_LENGTH = 500 // ck_purchase_return_text_len
export const PURCHASE_RETURN_NOTES_MAX_LENGTH = 1000 // ck_purchase_return_text_len
export const PURCHASE_RETURN_MAX_LINES = 500

/** Source type written on the stock movement of a posted return. The journal uses the accounting source type. */
export const PURCHASE_RETURN_SOURCE_TYPE = "purchase_return"

export const PURCHASE_RETURN_AUDIT_EVENTS = {
  CREATED: "purchase_return.created",
  UPDATED: "purchase_return.updated",
  DELETED: "purchase_return.deleted",
  POSTED: "purchase_return.posted",
  REVERSED: "purchase_return.reversed",
} as const
