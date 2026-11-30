import { roleErrorsHttpMap } from "../role/index.js"
import { purchaseReturnErrorsHttpMap } from "./purchase-return.errors.js"

export const purchaseReturnErrorMap = {
  ...purchaseReturnErrorsHttpMap,
  ROLE_PERMISSION_DENIED: roleErrorsHttpMap.ROLE_PERMISSION_DENIED,
} as const
