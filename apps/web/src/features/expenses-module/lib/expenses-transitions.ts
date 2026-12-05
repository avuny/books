import type {
  ExpenseAdvanceStatus,
  ExpenseClaimStatus,
  ExpenseLoanStatus,
} from "../types.js"

/** Which actions the UI may offer for an expense claim in this status. */
export interface AllowedExpenseClaimActions {
  /** DRAFT only, via `submitExpenseClaim`. */
  canSubmit: boolean
  /** DRAFT only, via `update`. */
  canEdit: boolean
  /** DRAFT / SUBMITTED, via the cancel endpoint. */
  canCancel: boolean
  /** SUBMITTED only, via `decideExpenseClaim` (any approve-holder except the requester). */
  canApprove: boolean
  /** SUBMITTED only, via `decideExpenseClaim` with REJECTED (a note is optional). */
  canReject: boolean
  /** APPROVED only, via `reimburseExpenseClaim` (CASH / BANK; PAYROLL refused until #469). */
  canReimburse: boolean
  /**
   * Never true: there is no expense-claim delete (D-EXP-1 — cancel
   * instead). Kept in the shape so call sites read `canDelete` and
   * offer nothing; the server has no delete endpoint.
   */
  canDelete: false
}

/**
 * Pure mirror of the server lifecycle (SPEC §3: DRAFT, SUBMITTED,
 * APPROVED, REJECTED, REIMBURSED). REJECTED and REIMBURSED are
 * terminal — nothing moves out of them. The server still enforces
 * every transition; this only decides what the UI offers.
 */
export function allowedExpenseClaimActions(
  status: ExpenseClaimStatus,
): AllowedExpenseClaimActions {
  switch (status) {
    case "DRAFT":
      return {
        canSubmit: true,
        canEdit: true,
        canCancel: true,
        canApprove: false,
        canReject: false,
        canReimburse: false,
        canDelete: false,
      }
    case "SUBMITTED":
      return {
        canSubmit: false,
        canEdit: false,
        canCancel: true,
        canApprove: true,
        canReject: true,
        canReimburse: false,
        canDelete: false,
      }
    case "APPROVED":
      return {
        canSubmit: false,
        canEdit: false,
        canCancel: false,
        canApprove: false,
        canReject: false,
        canReimburse: true,
        canDelete: false,
      }
    case "REJECTED":
    case "REIMBURSED":
      return {
        canSubmit: false,
        canEdit: false,
        canCancel: false,
        canApprove: false,
        canReject: false,
        canReimburse: false,
        canDelete: false,
      }
  }
}

/** Which actions the UI may offer for an advance in this status. */
export interface AllowedExpenseAdvanceActions {
  /** DRAFT only, via `submitExpenseAdvance`. */
  canSubmit: boolean
  /** DRAFT only, via `update`. */
  canEdit: boolean
  /** DRAFT / SUBMITTED, via the cancel endpoint. */
  canCancel: boolean
  /** SUBMITTED only, via `decideExpenseAdvance`. */
  canApprove: boolean
  /** SUBMITTED only, via `decideExpenseAdvance` with REJECTED. */
  canReject: boolean
  /** APPROVED only, via `giveExpenseAdvance` (posts `employee_advance_given`). */
  canGive: boolean
  /** GIVEN only, via `settleExpenseAdvance` (partial settlements keep it GIVEN). */
  canSettle: boolean
  /** GIVEN only, via `recoverExpenseAdvance` (D-EXP-3: standalone recovery event). */
  canRecover: boolean
  /** Never true: no advance delete (D-EXP-1). */
  canDelete: false
}

/**
 * Pure mirror of the server lifecycle (SPEC §3: DRAFT, SUBMITTED,
 * APPROVED, REJECTED, GIVEN, SETTLED, RECOVERED). REJECTED, SETTLED and
 * RECOVERED are terminal. Settling flips to SETTLED only when the
 * settled amount reaches the advance amount.
 */
export function allowedExpenseAdvanceActions(
  status: ExpenseAdvanceStatus,
): AllowedExpenseAdvanceActions {
  switch (status) {
    case "DRAFT":
      return {
        canSubmit: true,
        canEdit: true,
        canCancel: true,
        canApprove: false,
        canReject: false,
        canGive: false,
        canSettle: false,
        canRecover: false,
        canDelete: false,
      }
    case "SUBMITTED":
      return {
        canSubmit: false,
        canEdit: false,
        canCancel: true,
        canApprove: true,
        canReject: true,
        canGive: false,
        canSettle: false,
        canRecover: false,
        canDelete: false,
      }
    case "APPROVED":
      return {
        canSubmit: false,
        canEdit: false,
        canCancel: false,
        canApprove: false,
        canReject: false,
        canGive: true,
        canSettle: false,
        canRecover: false,
        canDelete: false,
      }
    case "GIVEN":
      return {
        canSubmit: false,
        canEdit: false,
        canCancel: false,
        canApprove: false,
        canReject: false,
        canGive: false,
        canSettle: true,
        canRecover: true,
        canDelete: false,
      }
    case "REJECTED":
    case "SETTLED":
    case "RECOVERED":
      return {
        canSubmit: false,
        canEdit: false,
        canCancel: false,
        canApprove: false,
        canReject: false,
        canGive: false,
        canSettle: false,
        canRecover: false,
        canDelete: false,
      }
  }
}

/** Which actions the UI may offer for a loan in this status. */
export interface AllowedExpenseLoanActions {
  /** DRAFT only, via `submitExpenseLoan`. */
  canSubmit: boolean
  /** DRAFT only, via `update`. */
  canEdit: boolean
  /** DRAFT / SUBMITTED, via the cancel endpoint. */
  canCancel: boolean
  /** SUBMITTED only, via `decideExpenseLoan` (creates the installment schedule). */
  canApprove: boolean
  /** SUBMITTED only, via `decideExpenseLoan` with REJECTED. */
  canReject: boolean
  /** APPROVED only, via `disburseExpenseLoan` (posts `employee_loan_disbursed`). */
  canDisburse: boolean
  /** Never true: no loan delete (D-EXP-1). */
  canDelete: false
}

/**
 * Pure mirror of the server lifecycle (SPEC §3: DRAFT, SUBMITTED,
 * APPROVED, REJECTED, DISBURSED, REPAID). REJECTED and REPAID are
 * terminal; installments are consumed by payroll, never by this UI.
 */
export function allowedExpenseLoanActions(
  status: ExpenseLoanStatus,
): AllowedExpenseLoanActions {
  switch (status) {
    case "DRAFT":
      return {
        canSubmit: true,
        canEdit: true,
        canCancel: true,
        canApprove: false,
        canReject: false,
        canDisburse: false,
        canDelete: false,
      }
    case "SUBMITTED":
      return {
        canSubmit: false,
        canEdit: false,
        canCancel: true,
        canApprove: true,
        canReject: true,
        canDisburse: false,
        canDelete: false,
      }
    case "APPROVED":
      return {
        canSubmit: false,
        canEdit: false,
        canCancel: false,
        canApprove: false,
        canReject: false,
        canDisburse: true,
        canDelete: false,
      }
    case "REJECTED":
    case "DISBURSED":
    case "REPAID":
      return {
        canSubmit: false,
        canEdit: false,
        canCancel: false,
        canApprove: false,
        canReject: false,
        canDisburse: false,
        canDelete: false,
      }
  }
}
