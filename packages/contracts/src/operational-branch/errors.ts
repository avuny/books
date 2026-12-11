/** operational_branch error codes. Public API: never rename or reuse one. */
export const OperationalBranchErrorCode = {
  OPERATIONAL_BRANCH_NOT_FOUND: "OPERATIONAL_BRANCH_NOT_FOUND",
  OPERATIONAL_BRANCH_CODE_TAKEN: "OPERATIONAL_BRANCH_CODE_TAKEN",
  OPERATIONAL_BRANCH_CODE_RESERVED: "OPERATIONAL_BRANCH_CODE_RESERVED",
  OPERATIONAL_BRANCH_ALREADY_ACTIVE: "OPERATIONAL_BRANCH_ALREADY_ACTIVE",
  OPERATIONAL_BRANCH_ALREADY_INACTIVE: "OPERATIONAL_BRANCH_ALREADY_INACTIVE",
  OPERATIONAL_BRANCH_DEFAULT_PROTECTED: "OPERATIONAL_BRANCH_DEFAULT_PROTECTED",
  // A later create asked to take the default from the branch that holds it: the remedy is set-default,
  // not a retry, so this is not DEFAULT_PROTECTED and not a plain conflict.
  OPERATIONAL_BRANCH_DEFAULT_TAKEN: "OPERATIONAL_BRANCH_DEFAULT_TAKEN",
  // set-default on an inactive branch: the remedy is to reactivate it first, which is a different
  // fix from moving the flag, so this is not DEFAULT_TAKEN and not ALREADY_INACTIVE.
  OPERATIONAL_BRANCH_DEFAULT_NOT_ELIGIBLE: "OPERATIONAL_BRANCH_DEFAULT_NOT_ELIGIBLE",
  OPERATIONAL_BRANCH_DEPENDENCY_ACTIVE: "OPERATIONAL_BRANCH_DEPENDENCY_ACTIVE",
  OPERATIONAL_BRANCH_CODE_LOCKED: "OPERATIONAL_BRANCH_CODE_LOCKED",
  OPERATIONAL_BRANCH_IN_USE: "OPERATIONAL_BRANCH_IN_USE",
} as const
export type OperationalBranchErrorCode =
  (typeof OperationalBranchErrorCode)[keyof typeof OperationalBranchErrorCode]
