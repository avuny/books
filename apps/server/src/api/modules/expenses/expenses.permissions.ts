import type { PermissionKey } from "@avuny/contracts"

/**
 * Expenses permission keys (HR 07, #470). Resource parts are
 * kebab-case, like leave ("list:hr-leave-request"); the registry
 * resources are hr_expense_claim / hr_advance / hr_loan /
 * hr_expense_category (SPEC §5, NAV.md §2). NAV.md writes the keys
 * with underscores (`list:hr_expense_claim`); the code precedent
 * wins.
 *
 * Claims, advances and loans are never deleted (D-EXP-1, leave
 * D-LVE-1 precedent: a DRAFT / SUBMITTED document is cancelled, so
 * there is no DELETE key for hr-expense-claim / hr-advance /
 * hr-loan. Giving, settling, recovering and disbursing are not
 * separately grantable actions (D-EXP-2): they run under
 * `update:hr-advance` / `update:hr-loan`; claim submit / cancel run
 * under create OR update (#1425, leave precedent) so a create-only
 * self-service member can submit their own draft. Reimbursement is its own
 * grantable action (`reimburse:hr-expense-claim`): paying money back
 * is not the same as editing a claim.
 */
export const EXPENSES_PERMISSIONS = {
  CLAIM_LIST: "list:hr-expense-claim",
  CLAIM_CREATE: "create:hr-expense-claim",
  CLAIM_READ: "read:hr-expense-claim",
  CLAIM_UPDATE: "update:hr-expense-claim",
  CLAIM_APPROVE: "approve:hr-expense-claim",
  CLAIM_REIMBURSE: "reimburse:hr-expense-claim",
  CLAIM_READ_ALL: "read_all:hr-expense-claim",
  ADVANCE_LIST: "list:hr-advance",
  ADVANCE_CREATE: "create:hr-advance",
  ADVANCE_READ: "read:hr-advance",
  ADVANCE_UPDATE: "update:hr-advance",
  ADVANCE_APPROVE: "approve:hr-advance",
  ADVANCE_READ_ALL: "read_all:hr-advance",
  LOAN_LIST: "list:hr-loan",
  LOAN_CREATE: "create:hr-loan",
  LOAN_READ: "read:hr-loan",
  LOAN_UPDATE: "update:hr-loan",
  LOAN_APPROVE: "approve:hr-loan",
  LOAN_READ_ALL: "read_all:hr-loan",
  CATEGORY_LIST: "list:hr-expense-category",
  CATEGORY_CREATE: "create:hr-expense-category",
  CATEGORY_READ: "read:hr-expense-category",
  CATEGORY_UPDATE: "update:hr-expense-category",
  CATEGORY_DELETE: "delete:hr-expense-category",
  // Posting authority (#963): the journal post route gates on
  // create:accounting; repost/repair routes create journals, so
  // they require the same grant, not approval/update grants.
  JOURNAL_POSTING: "create:accounting",
} as const satisfies Record<string, PermissionKey>
