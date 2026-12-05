import type {
  ExpenseAdvanceDto,
  ExpenseCategoryDto,
  ExpenseClaimDto,
  ExpenseLoanDto,
} from "../types.js"

/**
 * Display name for an expense category in the caller's language. Falls
 * back to the other language, then the code — a category is never shown
 * blank.
 */
export function getExpenseCategoryDisplayName(
  category: Pick<ExpenseCategoryDto, "nameEn" | "nameAr" | "code">,
  language: string,
): string {
  const primary =
    language.startsWith("ar") ? category.nameAr : category.nameEn
  if (primary.trim()) return primary
  const fallback =
    language.startsWith("ar") ? category.nameEn : category.nameAr
  if (fallback.trim()) return fallback
  return category.code
}

/** Short label for one claim in lists and dialogs: total + currency. */
export function describeExpenseClaim(
  claim: Pick<ExpenseClaimDto, "totalAmountMinor" | "currency">,
): string {
  return `${claim.totalAmountMinor} ${claim.currency}`
}

/** Short label for one advance in lists and dialogs: amount + currency. */
export function describeExpenseAdvance(
  advance: Pick<ExpenseAdvanceDto, "amountMinor" | "currency">,
): string {
  return `${advance.amountMinor} ${advance.currency}`
}

/** Short label for one loan in lists and dialogs: principal + currency. */
export function describeExpenseLoan(
  loan: Pick<ExpenseLoanDto, "principalMinor" | "currency">,
): string {
  return `${loan.principalMinor} ${loan.currency}`
}
