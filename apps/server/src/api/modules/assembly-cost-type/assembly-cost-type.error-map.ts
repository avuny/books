import { roleErrorsHttpMap } from "../role/index.js"
import { assemblyCostTypeErrorsHttpMap } from "./assembly-cost-type.errors.js"

export const assemblyCostTypeErrorMap = {
  ...assemblyCostTypeErrorsHttpMap,
  ROLE_PERMISSION_DENIED: roleErrorsHttpMap.ROLE_PERMISSION_DENIED,
} as const
