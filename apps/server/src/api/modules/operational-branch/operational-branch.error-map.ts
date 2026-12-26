import { roleErrorsHttpMap } from "../role/index.js"
import { operationalBranchErrorsHttpMap } from "./operational-branch.errors.js"

/** Everything a route of this module can return, including the shared permission error. */
export const operationalBranchErrorMap = {
  ...operationalBranchErrorsHttpMap,
  ROLE_PERMISSION_DENIED: roleErrorsHttpMap.ROLE_PERMISSION_DENIED,
} as const
