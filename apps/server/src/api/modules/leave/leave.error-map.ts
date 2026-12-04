import { roleErrorsHttpMap } from "../role/index.js"
import { leaveErrorsHttpMap } from "./leave.errors.js"

/** Combined map for routes: every Leave domain error + the shared denial. */
export const leaveErrorMap = {
  ...leaveErrorsHttpMap,
  ROLE_PERMISSION_DENIED: roleErrorsHttpMap.ROLE_PERMISSION_DENIED,
} as const
