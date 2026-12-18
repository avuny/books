/** Quick sale (point of sale): one idempotent request that creates order, delivery, invoice and payment. */

/**
 * `CANCELLED` is written only by the POS cancel route (#1613): a cashier abandoned the sale, its posted documents
 * were reversed, and the row records that a person ended it. It is deliberately not `COMPENSATED`, which means the
 * system reversed a sale after a terminal step failure: the cashier's history and an auditor's reconstruction need
 * to tell "abandoned" from "failed".
 */
export const POS_SALE_STATUSES = ["PROCESSING", "COMPLETED", "FAILED", "COMPENSATED", "CANCELLED"] as const
export type PosSaleStatus = (typeof POS_SALE_STATUSES)[number]

/** Steps in processing order. A resumed sale continues at the first step that has no stored document id. */
export const POS_SALE_STEPS = ["ORDER", "DELIVERY", "INVOICE", "PAYMENT"] as const
export type PosSaleStep = (typeof POS_SALE_STEPS)[number]

export const POS_SALE_IDEMPOTENCY_KEY_MIN_LENGTH = 8 // ck_pos_sale_key_len
export const POS_SALE_IDEMPOTENCY_KEY_MAX_LENGTH = 100 // ck_pos_sale_key_len
export const POS_SALE_REQUEST_HASH_LENGTH = 64 // ck_pos_sale_hash_len (sha-256 hex)
export const POS_SALE_ERROR_CODE_MAX_LENGTH = 100 // ck_pos_sale_error_len
export const POS_SALE_MAX_LINES = 200

/** Payment account kinds a quick sale can be paid into. Card goes to the Card Clearing account, never a real bank. */
export const POS_SALE_PAYMENT_METHODS = ["CASH", "CARD"] as const
export type PosSalePaymentMethod = (typeof POS_SALE_PAYMENT_METHODS)[number]

/**
 * Whether the sale's tax came from the organization's own classification. `TAX_NOT_CONFIGURED` is a recorded
 * state, never a zero: the sale is allowed, and the receipt says the organization has no tax configuration
 * rather than showing a tax line of nothing.
 *
 * `TAX_UNKNOWN` is history only. It marks rows written before this column existed whose stored evidence cannot
 * say whether a classification happened: a sale created after #1358 could carry a resolved code and a
 * legitimate zero, so calling those not-configured would state something false about the customer's tax. New
 * code never writes it (`posSaleTaxStatus`), and nothing may upgrade it to NOT_CONFIGURED.
 *
 * The rule behind it is section 3 of `docs/modules/tax/CLASSIFICATION.md` (missing configuration must never
 * resolve to zero) and the behaviour proposed on #1041.
 */
export const POS_SALE_TAX_STATUSES = ["TAX_RESOLVED", "TAX_NOT_CONFIGURED", "TAX_UNKNOWN"] as const
export type PosSaleTaxStatus = (typeof POS_SALE_TAX_STATUSES)[number]

/** The statuses new code may write. `TAX_UNKNOWN` is deliberately absent. */
export const POS_SALE_TAX_STATUSES_WRITABLE = ["TAX_RESOLVED", "TAX_NOT_CONFIGURED"] as const
export type PosSaleTaxStatusWritable = (typeof POS_SALE_TAX_STATUSES_WRITABLE)[number]

/** Name of the system-managed customer used when a sale has no registered customer (one per organization). */
export const POS_WALK_IN_CUSTOMER_NAME = "Walk-in Customer"

export const POS_SALE_AUDIT_EVENTS = {
  CREATED: "pos_sale.created",
  COMPLETED: "pos_sale.completed",
  FAILED: "pos_sale.failed",
  COMPENSATED: "pos_sale.compensated",
} as const
