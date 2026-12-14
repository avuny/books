import { roleErrorsHttpMap } from "../role/index.js"
import { orgStructureErrorsHttpMap } from "./org-structure.errors.js"

/** Combined map for routes: every org-structure domain error + the shared denial. */
export const orgStructureErrorMap = {
  ...orgStructureErrorsHttpMap,
  ROLE_PERMISSION_DENIED: roleErrorsHttpMap.ROLE_PERMISSION_DENIED,
} as const
