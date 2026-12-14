import { hasPermission, type PermissionSnapshot } from "@avuny/contracts"

import type { ExpenseAbilities } from "../types.js"

/**
 * Pure permission derivation for the expenses UI. Hiding is cosmetic
 * only; the server enforces every expenses permission. Keys follow
 * `apps/server/src/api/modules/expenses/expenses.permissions.ts`
 * (kebab-case resources; `hasPermission` normalizes them to the
 * registry's snake_case). There is no `read_sensitive` key for
 * expenses in NAV.md, so `canReadSensitive` is always false (see
 * `types.ts`).
 */
export function deriveExpenseAbilities(
  snapshot: PermissionSnapshot,
): ExpenseAbilities {
  return {
    canListClaims: hasPermission(snapshot, "list:hr-expense-claim"),
    canCreateClaim: hasPermission(snapshot, "create:hr-expense-claim"),
    canReadClaim: hasPermission(snapshot, "read:hr-expense-claim"),
    canUpdateClaim: hasPermission(snapshot, "update:hr-expense-claim"),
    canApproveClaim: hasPermission(snapshot, "approve:hr-expense-claim"),
    canReimburseClaim: hasPermission(
      snapshot,
      "reimburse:hr-expense-claim",
    ),
    canReadAllClaims: hasPermission(snapshot, "read_all:hr-expense-claim"),
    canListAdvances: hasPermission(snapshot, "list:hr-advance"),
    canCreateAdvance: hasPermission(snapshot, "create:hr-advance"),
    canReadAdvance: hasPermission(snapshot, "read:hr-advance"),
    canUpdateAdvance: hasPermission(snapshot, "update:hr-advance"),
    canApproveAdvance: hasPermission(snapshot, "approve:hr-advance"),
    canReadAllAdvances: hasPermission(snapshot, "read_all:hr-advance"),
    canListLoans: hasPermission(snapshot, "list:hr-loan"),
    canCreateLoan: hasPermission(snapshot, "create:hr-loan"),
    canReadLoan: hasPermission(snapshot, "read:hr-loan"),
    canUpdateLoan: hasPermission(snapshot, "update:hr-loan"),
    canApproveLoan: hasPermission(snapshot, "approve:hr-loan"),
    canReadAllLoans: hasPermission(snapshot, "read_all:hr-loan"),
    canListCategories: hasPermission(snapshot, "list:hr-expense-category"),
    canCreateCategory: hasPermission(
      snapshot,
      "create:hr-expense-category",
    ),
    canReadCategory: hasPermission(snapshot, "read:hr-expense-category"),
    canUpdateCategory: hasPermission(
      snapshot,
      "update:hr-expense-category",
    ),
    canDeleteCategory: hasPermission(
      snapshot,
      "delete:hr-expense-category",
    ),
    canReadSensitive: false,
  }
}
