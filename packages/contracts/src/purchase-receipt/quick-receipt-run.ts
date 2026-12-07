/**
 * Quick receive-and-pay run: one purchase order becomes a posted receipt, a posted vendor bill and a posted
 * vendor payment. The browser runs one step per request (a single request passes the Worker subrequest
 * limit), so the run record is what makes a lost response or a closed tab recoverable. The run is not a
 * document: the receipt, bill and payment stay the documents they already are, and the run only remembers
 * which of them one action created.
 */

export const QUICK_RECEIPT_RUN_STATUSES = [
  "PROCESSING",
  "COMPLETED",
  "FAILED",
  "COMPENSATED",
] as const
export type QuickReceiptRunStatus = (typeof QUICK_RECEIPT_RUN_STATUSES)[number]

/**
 * Steps in processing order. A resumed run continues at the step after the last finished one. The POST steps
 * are separate from their create steps because posting writes journals, and a retry has to be able to tell
 * "created but not posted" from "posted".
 */
export const QUICK_RECEIPT_RUN_STEPS = [
  "RECEIPT",
  "RECEIPT_POST",
  "BILL",
  "BILL_POST",
  "PAYMENT",
  "PAYMENT_POST",
] as const
export type QuickReceiptRunStep = (typeof QUICK_RECEIPT_RUN_STEPS)[number]

export const QUICK_RECEIPT_KEY_MIN_LENGTH = 8 // ck_quick_receipt_run_key_len
export const QUICK_RECEIPT_KEY_MAX_LENGTH = 100 // ck_quick_receipt_run_key_len
export const QUICK_RECEIPT_REQUEST_HASH_LENGTH = 64 // ck_quick_receipt_run_hash_len (sha-256 hex)
export const QUICK_RECEIPT_ERROR_CODE_MAX_LENGTH = 100 // ck_quick_receipt_run_error_len

export const QUICK_RECEIPT_AUDIT_EVENTS = {
  STARTED: "quick_receipt.started",
  COMPLETED: "quick_receipt.completed",
  FAILED: "quick_receipt.failed",
  COMPENSATED: "quick_receipt.compensated",
} as const

export const QuickReceiptErrorCode = {
  QUICK_RECEIPT_RUN_NOT_FOUND: "QUICK_RECEIPT_RUN_NOT_FOUND",
  /** The same key was sent with a different body. Never a silent resume. */
  QUICK_RECEIPT_KEY_REUSED: "QUICK_RECEIPT_KEY_REUSED",
  QUICK_RECEIPT_IN_PROGRESS: "QUICK_RECEIPT_IN_PROGRESS",
  /** A second run for the same purchase order while one is still open. */
  QUICK_RECEIPT_RUN_ALREADY_OPEN: "QUICK_RECEIPT_RUN_ALREADY_OPEN",
  QUICK_RECEIPT_NOT_COMPENSABLE: "QUICK_RECEIPT_NOT_COMPENSABLE",
  QUICK_RECEIPT_STEP_FAILED: "QUICK_RECEIPT_STEP_FAILED",
  QUICK_RECEIPT_COMPENSATED: "QUICK_RECEIPT_COMPENSATED",
} as const

export type QuickReceiptErrorCode =
  (typeof QuickReceiptErrorCode)[keyof typeof QuickReceiptErrorCode]
