import { roleErrorsHttpMap } from "../role/index.js"
import { paymentMethodErrorsHttpMap } from "./payment-method.errors.js"

export const paymentMethodErrorMap = {
  ...paymentMethodErrorsHttpMap,
  ROLE_PERMISSION_DENIED: roleErrorsHttpMap.ROLE_PERMISSION_DENIED,
} as const
