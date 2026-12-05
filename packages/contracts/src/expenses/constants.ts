import type { ActivityLogAction } from "../activity-log/index.js"

/**
 * Expense claim lifecycle (expenses SPEC §3, §4 R5). A claim starts
 * DRAFT, is submitted to SUBMITTED, and is decided once (APPROVED or
 * REJECTED). An APPROVED claim is REIMBURSED once the money is paid
 * back — through payroll (inside the payroll journal, §4 R5) or as a
 * standalone payment (event `expense_reimbursement`). A decided claim
 * cannot change state again (HR_EXPENSE_CLAIM_INVALID_STATE /
 * HR_EXPENSE_CLAIM_ALREADY_DECIDED, 409). Claims are never deleted:
 * they are financial history, and a DRAFT / SUBMITTED claim is
 * cancelled by rejecting it — the leave D-LVE-1 precedent (open
 * question D-EXP-1: confirm with Bot-001 that no delete action is
 * wanted for claims, advances or loans).
 */
export const EXPENSE_CLAIM_STATUSES = [
  "DRAFT",
  "SUBMITTED",
  "APPROVED",
  "REJECTED",
  "REIMBURSED",
] as const
export type ExpenseClaimStatus = (typeof EXPENSE_CLAIM_STATUSES)[number]

/** The decision an approver records on a claim, advance or loan (SPEC §4 R2, H12). */
export const EXPENSE_CLAIM_DECISIONS = ["APPROVED", "REJECTED"] as const
export type ExpenseClaimDecision = (typeof EXPENSE_CLAIM_DECISIONS)[number]

/**
 * Advance lifecycle (expenses SPEC §3, §4 R5). DRAFT → SUBMITTED →
 * APPROVED, then GIVEN once the cash is handed over (posts
 * `employee_advance_given`), then SETTLED (settled by expenses
 * against receipts, posts `employee_advance_settled`) or RECOVERED
 * (recovered through payroll, inside the payroll journal). A
 * REJECTED advance never pays out. `settledAmountMinor` on the row
 * tracks partial settlement; the status flips to SETTLED only when
 * the settled amount reaches the advance amount.
 */
export const EXPENSE_ADVANCE_STATUSES = [
  "DRAFT",
  "SUBMITTED",
  "APPROVED",
  "REJECTED",
  "GIVEN",
  "SETTLED",
  "RECOVERED",
] as const
export type ExpenseAdvanceStatus = (typeof EXPENSE_ADVANCE_STATUSES)[number]

/**
 * Loan lifecycle (expenses SPEC §3, §4 R3). DRAFT → SUBMITTED →
 * APPROVED, then DISBURSED once the principal is paid out (posts
 * `employee_loan_disbursed`); the installments created at approval
 * are consumed by payroll as deduction lines, and the loan is
 * REPAID when the outstanding balance reaches zero. No interest in
 * v1 (D-HR-14, APPROVED 2026-12-01).
 */
export const EXPENSE_LOAN_STATUSES = [
  "DRAFT",
  "SUBMITTED",
  "APPROVED",
  "REJECTED",
  "DISBURSED",
  "REPAID",
] as const
export type ExpenseLoanStatus = (typeof EXPENSE_LOAN_STATUSES)[number]

/** Loan installment lifecycle (SPEC §4 R3). Installments are created at approval, never by the client. */
export const EXPENSE_LOAN_INSTALLMENT_STATUSES = ["PENDING", "PAID"] as const
export type ExpenseLoanInstallmentStatus =
  (typeof EXPENSE_LOAN_INSTALLMENT_STATUSES)[number]

/**
 * Shared lifecycle for expense categories (expenses SPEC §3, D-HR-8).
 * Categories are seeded empty and set by the organization (D-HR-15,
 * APPROVED 2026-12-01); a new category starts DRAFT and becomes
 * usable when ACTIVE. INACTIVE is how a referenced category is
 * retired instead of deleted.
 */
export const EXPENSE_CATEGORY_STATUSES = ["DRAFT", "ACTIVE", "INACTIVE"] as const
export type ExpenseCategoryStatus = (typeof EXPENSE_CATEGORY_STATUSES)[number]

/** How an approved claim is reimbursed (SPEC §4 R5). PAYROLL is refused until payroll (#469) merges (AC4 open item). */
export const EXPENSE_REIMBURSEMENT_METHODS = ["PAYROLL", "CASH", "BANK"] as const
export type ExpenseReimbursementMethod =
  (typeof EXPENSE_REIMBURSEMENT_METHODS)[number]

/** How an advance or loan is paid out (cash or bank account, accounting `method`). */
export const EXPENSE_PAYOUT_METHODS = ["CASH", "BANK"] as const
export type ExpensePayoutMethod = (typeof EXPENSE_PAYOUT_METHODS)[number]

// Audit events (expenses SPEC §6, H13). The action strings are derived
// from the registry (modules/registry.ts), so only registry events may
// appear here — `as const satisfies Record<string, ActivityLogAction>`
// would fail typecheck otherwise. Submitting a claim / advance / loan
// logs `<resource>.updated` (the status change is an update); a
// REJECTED decision also logs `<resource>.updated` (leave D-LVE-8
// precedent: the registry has no `reject` action, so the update
// action's event is the valid one). Giving an advance, settling it,
// recovering it, and disbursing a loan likewise log `updated` — the
// registry carries no `give` / `settle` / `recover` / `disburse`
// action for them (D-EXP-2: add dedicated actions only if Bot-001
// wants those transitions as separately grantable actions). APPROVED
// logs `<resource>.approved`; a standalone reimbursement logs
// `hr_expense_claim.reimbursed`.
export const EXPENSE_CLAIM_AUDIT_EVENTS = {
  CREATED: "hr_expense_claim.created",
  UPDATED: "hr_expense_claim.updated",
  APPROVED: "hr_expense_claim.approved",
  REIMBURSED: "hr_expense_claim.reimbursed",
} as const satisfies Record<string, ActivityLogAction>

export const EXPENSE_ADVANCE_AUDIT_EVENTS = {
  CREATED: "hr_advance.created",
  UPDATED: "hr_advance.updated",
  APPROVED: "hr_advance.approved",
} as const satisfies Record<string, ActivityLogAction>

export const EXPENSE_LOAN_AUDIT_EVENTS = {
  CREATED: "hr_loan.created",
  UPDATED: "hr_loan.updated",
  APPROVED: "hr_loan.approved",
} as const satisfies Record<string, ActivityLogAction>

export const EXPENSE_CATEGORY_AUDIT_EVENTS = {
  CREATED: "hr_expense_category.created",
  UPDATED: "hr_expense_category.updated",
  DELETED: "hr_expense_category.deleted",
} as const satisfies Record<string, ActivityLogAction>

/**
 * Money is integer minor units in the organization currency only
 * (H2, expenses SPEC §4 R1): contracts carry amounts as strings of
 * digits, never floats, never a foreign currency. 15 digits keeps
 * every stored line below 2^53 (money() is a bigint in number mode),
 * the accounting amount limit (ACCOUNTING_AMOUNT_MAX_DIGITS).
 */
export const EXPENSE_AMOUNT_MINOR_REGEX = /^\d{1,15}$/
export const EXPENSE_AMOUNT_MINOR_MAX_DIGITS = 15
/** ISO-4217 alphabetic code, three uppercase letters (org currency, H2). */
export const EXPENSE_CURRENCY_REGEX = /^[A-Z]{3}$/

// Limits that back database check constraints
export const EXPENSE_CATEGORY_CODE_MIN_LENGTH = 1
export const EXPENSE_CATEGORY_CODE_MAX_LENGTH = 32 // ck_hr_expense_category_code_len
export const EXPENSE_NAME_MIN_LENGTH = 1
export const EXPENSE_NAME_MAX_LENGTH = 150 // ck_hr_expense_category_name_en_len
export const EXPENSE_DESCRIPTION_MIN_LENGTH = 1
export const EXPENSE_DESCRIPTION_MAX_LENGTH = 500 // ck_hr_expense_claim_line_description_len
export const EXPENSE_PURPOSE_MIN_LENGTH = 1
export const EXPENSE_PURPOSE_MAX_LENGTH = 500 // ck_hr_advance_purpose_len
export const EXPENSE_NOTE_MIN_LENGTH = 1
export const EXPENSE_NOTE_MAX_LENGTH = 500 // ck_hr_expense_claim_note_len
export const EXPENSE_DECISION_NOTE_MAX_LENGTH = 500 // ck_hr_expense_claim_decision_note_len
/** Mapping key of the expense account a category posts to (ACCOUNT_MAPPING_KEYS); null means the GENERAL_EXPENSES default. */
export const EXPENSE_MAPPING_KEY_MAX_LENGTH = 64
/** A claim needs at least one line; the web form caps the lines per claim. */
export const EXPENSE_CLAIM_LINES_MIN = 1
export const EXPENSE_CLAIM_LINES_MAX = 100
/** Loan term in installments (SPEC §4 R3: installments are payroll deduction lines). */
export const EXPENSE_LOAN_INSTALLMENTS_MIN = 1
export const EXPENSE_LOAN_INSTALLMENTS_MAX = 120

// Query & pagination constants
export const EXPENSE_DEFAULT_PAGE = 1
export const EXPENSE_DEFAULT_PAGE_SIZE = 20
export const EXPENSE_MAX_PAGE_SIZE = 100
export const EXPENSE_SEARCH_MAX_LENGTH = 100
export const EXPENSE_OPTION_DEFAULT_LIMIT = 20
export const EXPENSE_OPTION_MAX_LIMIT = 50
