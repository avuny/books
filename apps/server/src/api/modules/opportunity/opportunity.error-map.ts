import { roleErrorsHttpMap } from "../role/index.js"
import { opportunityErrorsHttpMap } from "./opportunity.errors.js"

/** Combined map for routes: every Opportunity domain error + the shared denial. */
export const opportunityErrorMap = {
  ...opportunityErrorsHttpMap,
  ROLE_PERMISSION_DENIED: roleErrorsHttpMap.ROLE_PERMISSION_DENIED,
} as const
