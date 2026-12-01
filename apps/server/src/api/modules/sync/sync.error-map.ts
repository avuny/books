import { roleErrorsHttpMap } from "../role/index.js"
import { syncErrorsHttpMap } from "./sync.errors.js"

/** Combined map for routes: every Sync domain error + the shared denial. */
export const syncErrorMap = {
  ...syncErrorsHttpMap,
  ROLE_PERMISSION_DENIED: roleErrorsHttpMap.ROLE_PERMISSION_DENIED,
} as const
