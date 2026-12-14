import { roleErrorsHttpMap } from "../role/index.js"
import { salesReturnErrorsHttpMap } from "./sales-return.errors.js"

export const salesReturnErrorMap = {
  ...salesReturnErrorsHttpMap,
  ROLE_PERMISSION_DENIED: roleErrorsHttpMap.ROLE_PERMISSION_DENIED,
} as const
