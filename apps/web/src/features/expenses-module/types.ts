import type {
  CancelExpenseAdvanceInput,
  CancelExpenseClaimInput,
  CancelExpenseLoanInput,
  CreateExpenseAdvanceInput,
  CreateExpenseCategoryInput,
  CreateExpenseClaimInput,
  CreateExpenseLoanInput,
  DecideExpenseAdvanceInput,
  DecideExpenseClaimInput,
  DecideExpenseLoanInput,
  DisburseExpenseLoanInput,
  ExpenseAdvanceDto,
  ExpenseAdvanceStatus,
  ExpenseCategoryDto,
  ExpenseCategoryOptionDto,
  ExpenseCategoryStatus,
  ExpenseClaimDecision,
  ExpenseClaimDto,
  ExpenseClaimLineDto,
  ExpenseClaimLineInput,
  ExpenseClaimStatus,
  ExpenseEmployeeBalanceDto,
  ExpenseLoanDto,
  ExpenseLoanInstallmentDto,
  ExpenseLoanInstallmentStatus,
  ExpenseLoanStatus,
  ExpensePayoutMethod,
  ExpenseReimbursementMethod,
  GiveExpenseAdvanceInput,
  RecoverExpenseAdvanceInput,
  ReimburseExpenseClaimInput,
  SettleExpenseAdvanceInput,
  UpdateExpenseAdvanceInput,
  UpdateExpenseCategoryInput,
  UpdateExpenseClaimInput,
  UpdateExpenseLoanInput,
} from "@avuny/contracts/expenses"
import {
  EXPENSE_ADVANCE_STATUSES,
  EXPENSE_CATEGORY_STATUSES,
  EXPENSE_CLAIM_STATUSES,
  EXPENSE_LOAN_STATUSES,
} from "@avuny/contracts/expenses"

export type {
  CancelExpenseAdvanceInput,
  CancelExpenseClaimInput,
  CancelExpenseLoanInput,
  CreateExpenseAdvanceInput,
  CreateExpenseCategoryInput,
  CreateExpenseClaimInput,
  CreateExpenseLoanInput,
  DecideExpenseAdvanceInput,
  DecideExpenseClaimInput,
  DecideExpenseLoanInput,
  DisburseExpenseLoanInput,
  ExpenseAdvanceDto,
  ExpenseAdvanceStatus,
  ExpenseCategoryDto,
  ExpenseCategoryOptionDto,
  ExpenseCategoryStatus,
  ExpenseClaimDecision,
  ExpenseClaimDto,
  ExpenseClaimLineDto,
  ExpenseClaimLineInput,
  ExpenseClaimStatus,
  ExpenseEmployeeBalanceDto,
  ExpenseLoanDto,
  ExpenseLoanInstallmentDto,
  ExpenseLoanInstallmentStatus,
  ExpenseLoanStatus,
  ExpensePayoutMethod,
  ExpenseReimbursementMethod,
  GiveExpenseAdvanceInput,
  RecoverExpenseAdvanceInput,
  ReimburseExpenseClaimInput,
  SettleExpenseAdvanceInput,
  UpdateExpenseAdvanceInput,
  UpdateExpenseCategoryInput,
  UpdateExpenseClaimInput,
  UpdateExpenseLoanInput,
}
export {
  EXPENSE_ADVANCE_STATUSES,
  EXPENSE_CATEGORY_STATUSES,
  EXPENSE_CLAIM_STATUSES,
  EXPENSE_LOAN_STATUSES,
}

// RECONCILED (Bot-007, 2026-12-05): every name above is the real
// `packages/contracts/src/expenses` export — contracts is the source of
// truth and the web never redefines a shape. The server sends no
// denormalized employee / category names: the feature resolves display
// names client-side (`useEmployeeNames` / `useExpenseCategoryNames` in
// `expenses-api.ts`). There is no claim / advance / loan delete (D-EXP-1),
// no separate approve/reject calls (`decideExpenseClaim` /
// `decideExpenseAdvance` / `decideExpenseLoan` cover both), and no
// payroll reimbursement until #469 merges (AC4 open item).

// UI-only types live here, never in the contracts.

/** List tab scope: every document, or one status. */
export type ExpenseClaimScope = "all" | ExpenseClaimStatus
export type ExpenseAdvanceScope = "all" | ExpenseAdvanceStatus
export type ExpenseLoanScope = "all" | ExpenseLoanStatus
export type ExpenseCategoryScope = "all" | ExpenseCategoryStatus

/**
 * What the signed-in user may do with expenses; used ONLY to show/hide UI.
 * Permission keys follow `apps/server/src/api/modules/expenses/
 * expenses.permissions.ts` (kebab-case resources; `hasPermission`
 * normalizes them to the registry's snake_case). The expenses module
 * has NO `read_sensitive` key in NAV.md, so `canReadSensitive` is always
 * false: expense DTOs carry no sensitive fields (no national IDs, no
 * salary data). A document's lines are visible only inside the caller's
 * scope (own / reports / all), which the server enforces.
 */
export interface ExpenseAbilities {
  canListClaims: boolean
  canCreateClaim: boolean
  canReadClaim: boolean
  canUpdateClaim: boolean
  canApproveClaim: boolean
  canReimburseClaim: boolean
  canReadAllClaims: boolean
  canListAdvances: boolean
  canCreateAdvance: boolean
  canReadAdvance: boolean
  canUpdateAdvance: boolean
  canApproveAdvance: boolean
  canReadAllAdvances: boolean
  canListLoans: boolean
  canCreateLoan: boolean
  canReadLoan: boolean
  canUpdateLoan: boolean
  canApproveLoan: boolean
  canReadAllLoans: boolean
  canListCategories: boolean
  canCreateCategory: boolean
  canReadCategory: boolean
  canUpdateCategory: boolean
  canDeleteCategory: boolean
  canReadSensitive: false
}
