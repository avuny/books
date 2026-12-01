import { roleErrorsHttpMap } from "../role/index.js"
import { assemblyOrderErrorsHttpMap } from "./assembly-order.errors.js"

export const assemblyOrderErrorMap = {
  ...assemblyOrderErrorsHttpMap,
  ROLE_PERMISSION_DENIED: roleErrorsHttpMap.ROLE_PERMISSION_DENIED,
} as const
