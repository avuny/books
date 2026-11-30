import { roleErrorsHttpMap } from "../role/index.js"
import { activityErrorsHttpMap } from "./activity.errors.js"

/** Combined map for routes: every Activity domain error + the shared denial. */
export const activityErrorMap = {
  ...activityErrorsHttpMap,
  ROLE_PERMISSION_DENIED: roleErrorsHttpMap.ROLE_PERMISSION_DENIED,
} as const
