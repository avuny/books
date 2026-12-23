import { roleErrorsHttpMap } from "../role/index.js"
import {
  orgStructureErrorsHttpMap,
  translationErrorsHttpMap,
} from "./org-structure.errors.js"

/** Combined map for routes: every org-structure domain error + the shared denial. */
export const orgStructureErrorMap = {
  ...orgStructureErrorsHttpMap,
  ...translationErrorsHttpMap,
  ROLE_PERMISSION_DENIED: roleErrorsHttpMap.ROLE_PERMISSION_DENIED,
} as const
