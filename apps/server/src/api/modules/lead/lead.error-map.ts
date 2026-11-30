import { roleErrorsHttpMap } from "../role/index.js"
import { leadErrorsHttpMap } from "./lead.errors.js"

/** Combined map for routes: every Lead domain error + the shared denial. */
export const leadErrorMap = {
  ...leadErrorsHttpMap,
  ROLE_PERMISSION_DENIED: roleErrorsHttpMap.ROLE_PERMISSION_DENIED,
} as const
