import { roleErrorsHttpMap } from "../role/index.js"
import { employeeErrorsHttpMap } from "./employee.errors.js"

/** Combined map for routes: every Employee domain error + the shared denial. */
export const employeeErrorMap = {
  ...employeeErrorsHttpMap,
  ROLE_PERMISSION_DENIED: roleErrorsHttpMap.ROLE_PERMISSION_DENIED,
} as const
