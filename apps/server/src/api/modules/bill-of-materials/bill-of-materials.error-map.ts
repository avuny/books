import { roleErrorsHttpMap } from "../role/index.js"
import { billOfMaterialsErrorsHttpMap } from "./bill-of-materials.errors.js"

export const billOfMaterialsErrorMap = {
  ...billOfMaterialsErrorsHttpMap,
  ROLE_PERMISSION_DENIED: roleErrorsHttpMap.ROLE_PERMISSION_DENIED,
} as const
