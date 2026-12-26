import type { ErrorMeta } from "@avuny/utils"
import type { OperationalBranchErrorCode } from "@avuny/contracts"

/**
 * HTTP status per branch domain error. Permission errors come from the role module.
 * The messages here are the English fallback; the translatable copy lives in the contract locales.
 */
export const operationalBranchErrorsHttpMap = {
  OPERATIONAL_BRANCH_NOT_FOUND: {
    statusCode: 404,
    responseMessage: "Branch not found",
  },
  OPERATIONAL_BRANCH_CODE_TAKEN: {
    statusCode: 409,
    responseMessage: "A branch with this code already exists",
  },
  OPERATIONAL_BRANCH_CODE_RESERVED: {
    statusCode: 422,
    responseMessage: "This code belongs to the branch the system creates",
  },
  OPERATIONAL_BRANCH_ALREADY_ACTIVE: {
    statusCode: 409,
    responseMessage: "The branch is already active",
  },
  OPERATIONAL_BRANCH_ALREADY_INACTIVE: {
    statusCode: 409,
    responseMessage: "The branch is already inactive",
  },
  OPERATIONAL_BRANCH_DEFAULT_PROTECTED: {
    statusCode: 409,
    responseMessage: "The default branch cannot be deactivated or deleted; choose another default first",
  },
  OPERATIONAL_BRANCH_DEFAULT_TAKEN: {
    statusCode: 409,
    responseMessage: "Another branch is already the default; use set-default to move it",
  },
  OPERATIONAL_BRANCH_DEFAULT_NOT_ELIGIBLE: {
    statusCode: 422,
    responseMessage: "Only an active branch can be the default",
  },
  OPERATIONAL_BRANCH_DEPENDENCY_ACTIVE: {
    statusCode: 409,
    responseMessage: "The branch still has active dependencies",
  },
  OPERATIONAL_BRANCH_CODE_LOCKED: {
    statusCode: 409,
    responseMessage: "The code cannot change once the branch is used in a posted document",
  },
  OPERATIONAL_BRANCH_IN_USE: {
    statusCode: 409,
    responseMessage: "The branch is used by other records",
  },
} as const satisfies Record<OperationalBranchErrorCode, ErrorMeta>
