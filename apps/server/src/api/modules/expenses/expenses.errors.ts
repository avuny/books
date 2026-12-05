import { ExpenseErrorCode } from "@avuny/contracts/expenses"
import type { ErrorMeta } from "@avuny/utils"

export { ExpenseErrorCode }

/**
 * HTTP metadata for every expenses domain error. Statuses follow the
 * contracts comment in `packages/contracts/src/expenses/errors.ts`
 * (contracts is the authority): not-found 404, scope / module-disabled
 * / self-approval denials 403, conflicts 409, semantically unusable
 * input 422. Every code in `ExpenseErrorCode` has an entry here — the
 * `satisfies` enforces it — even the ones the service never raises
 * (installment not-found is raised only by the payroll seam), so a
 * route can list them without a missing-key failure. The
 * `responseMessage` values match the contracts locale English strings
 * (the intl translation wins at runtime; this is the fallback).
 *
 * `HR_ACCOUNT_MAPPING_MISSING` carries a plain message here: the
 * contracts locale message contains a `{key}` placeholder
 * ("...missing for this posting: {key}.") that `handleResult` cannot
 * fill (it passes no interpolation variables), so the placeholder
 * would reach the user literally. The service names the missing key
 * in its failure `msg` (which is logged), and the mapping gap is
 * flagged for Bot-001 in the PR body.
 */
export const expensesErrorsHttpMap = {
  HR_EXPENSE_CLAIM_NOT_FOUND: {
    statusCode: 404,
    responseMessage: "Expense claim not found.",
  },
  HR_EXPENSE_CLAIM_FORBIDDEN: {
    statusCode: 403,
    responseMessage:
      "You do not have permission to perform this expense action.",
  },
  HR_EXPENSE_CLAIM_MODULE_DISABLED: {
    statusCode: 403,
    responseMessage: "Expense claims are disabled for this organization.",
  },
  HR_EXPENSE_CLAIM_EMPLOYEE_NOT_FOUND: {
    statusCode: 404,
    responseMessage: "Employee not found.",
  },
  HR_EXPENSE_CLAIM_CATEGORY_NOT_FOUND: {
    statusCode: 404,
    responseMessage: "Expense category not found.",
  },
  HR_EXPENSE_CLAIM_SELF_APPROVAL: {
    statusCode: 403,
    responseMessage: "You cannot approve your own expense claim.",
  },
  HR_EXPENSE_CLAIM_INVALID_STATE: {
    statusCode: 409,
    responseMessage: "This expense claim cannot change state in this way.",
  },
  HR_EXPENSE_CLAIM_ALREADY_DECIDED: {
    statusCode: 409,
    responseMessage: "This expense claim has already been decided.",
  },
  HR_EXPENSE_CLAIM_INVALID_AMOUNT: {
    statusCode: 422,
    responseMessage: "The expense amount must be greater than zero.",
  },
  HR_EXPENSE_CLAIM_NO_LINES: {
    statusCode: 422,
    responseMessage: "An expense claim needs at least one line.",
  },
  HR_EXPENSE_CLAIM_PAYROLL_REIMBURSEMENT_REFUSED: {
    statusCode: 409,
    responseMessage:
      "Reimbursement through payroll is not available yet: payroll has not been set up.",
  },
  HR_ADVANCE_NOT_FOUND: {
    statusCode: 404,
    responseMessage: "Advance not found.",
  },
  HR_ADVANCE_FORBIDDEN: {
    statusCode: 403,
    responseMessage:
      "You do not have permission to perform this advance action.",
  },
  HR_ADVANCE_MODULE_DISABLED: {
    statusCode: 403,
    responseMessage: "Advances are disabled for this organization.",
  },
  HR_ADVANCE_EMPLOYEE_NOT_FOUND: {
    statusCode: 404,
    responseMessage: "Employee not found.",
  },
  HR_ADVANCE_SELF_APPROVAL: {
    statusCode: 403,
    responseMessage: "You cannot approve your own advance.",
  },
  HR_ADVANCE_INVALID_STATE: {
    statusCode: 409,
    responseMessage: "This advance cannot change state in this way.",
  },
  HR_ADVANCE_ALREADY_DECIDED: {
    statusCode: 409,
    responseMessage: "This advance has already been decided.",
  },
  HR_ADVANCE_INVALID_AMOUNT: {
    statusCode: 422,
    responseMessage: "The advance amount must be greater than zero.",
  },
  HR_ADVANCE_SETTLEMENT_EXCEEDS_BALANCE: {
    statusCode: 409,
    responseMessage: "The settlement is larger than the advance balance.",
  },
  HR_LOAN_NOT_FOUND: {
    statusCode: 404,
    responseMessage: "Loan not found.",
  },
  HR_LOAN_FORBIDDEN: {
    statusCode: 403,
    responseMessage: "You do not have permission to perform this loan action.",
  },
  HR_LOAN_MODULE_DISABLED: {
    statusCode: 403,
    responseMessage: "Loans are disabled for this organization.",
  },
  HR_LOAN_EMPLOYEE_NOT_FOUND: {
    statusCode: 404,
    responseMessage: "Employee not found.",
  },
  HR_LOAN_SELF_APPROVAL: {
    statusCode: 403,
    responseMessage: "You cannot approve your own loan.",
  },
  HR_LOAN_INVALID_STATE: {
    statusCode: 409,
    responseMessage: "This loan cannot change state in this way.",
  },
  HR_LOAN_ALREADY_DECIDED: {
    statusCode: 409,
    responseMessage: "This loan has already been decided.",
  },
  HR_LOAN_INVALID_AMOUNT: {
    statusCode: 422,
    responseMessage: "The loan amount must be greater than zero.",
  },
  HR_LOAN_INVALID_INSTALLMENTS: {
    statusCode: 422,
    responseMessage: "The number of installments must be between 1 and 120.",
  },
  HR_LOAN_INSTALLMENT_NOT_FOUND: {
    statusCode: 404,
    responseMessage: "Loan installment not found.",
  },
  HR_LOAN_INSTALLMENT_INVALID_STATE: {
    statusCode: 409,
    responseMessage: "This installment cannot change state in this way.",
  },
  HR_EXPENSE_CATEGORY_NOT_FOUND: {
    statusCode: 404,
    responseMessage: "Expense category not found.",
  },
  HR_EXPENSE_CATEGORY_MODULE_DISABLED: {
    statusCode: 403,
    responseMessage:
      "Expense categories are disabled for this organization.",
  },
  HR_EXPENSE_CATEGORY_CODE_CONFLICT: {
    statusCode: 409,
    responseMessage: "A category with this code already exists.",
  },
  HR_EXPENSE_CATEGORY_REFERENCED: {
    statusCode: 409,
    responseMessage: "This category is still in use and cannot be deleted.",
  },
  HR_ACCOUNT_MAPPING_MISSING: {
    statusCode: 409,
    responseMessage: "No account is mapped to a required posting role.",
  },
} as const satisfies Record<ExpenseErrorCode, ErrorMeta>

/**
 * Accounting codes the expenses service surfaces unchanged through HR
 * routes (never invented by HR). `JOURNAL_NOT_POSTED_MODULE_OFF` is
 * the shared accounting module-off code — it exists in no contracts
 * errors object yet (only in the hr_expenses softDependsOn reason),
 * so it is defined here as a string literal pending the accounting
 * owner adding it to `AccountingErrorCode`. `JOURNAL_ENTRY_PERIOD_CLOSED`
 * is accounting's own code (409 there too, same message).
 */
export const expensesPostingErrorsHttpMap = {
  JOURNAL_NOT_POSTED_MODULE_OFF: {
    statusCode: 403,
    responseMessage: "Accounting is disabled for this organization.",
  },
  JOURNAL_ENTRY_PERIOD_CLOSED: {
    statusCode: 409,
    responseMessage: "The entry date falls in a closed accounting period.",
  },
} as const
