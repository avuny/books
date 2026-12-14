import { UnitConversionErrorCode as Code } from "@avuny/contracts"
import { unitConversionErrorsHttpMap as errors } from "./unit-conversion.errors.js"

export const unitConversionErrorMap = {
  UNIT_CONVERSION_NOT_FOUND: errors.UNIT_CONVERSION_NOT_FOUND,
  UNIT_CONVERSION_FORBIDDEN: errors.UNIT_CONVERSION_FORBIDDEN,
  UNIT_CONVERSION_UNIT_NOT_FOUND: errors.UNIT_CONVERSION_UNIT_NOT_FOUND,
  UNIT_CONVERSION_SAME_UNIT: errors.UNIT_CONVERSION_SAME_UNIT,
  UNIT_CONVERSION_TYPE_MISMATCH: errors.UNIT_CONVERSION_TYPE_MISMATCH,
  UNIT_CONVERSION_DUPLICATE: errors.UNIT_CONVERSION_DUPLICATE,
  UNIT_CONVERSION_INVALID_FACTOR: errors.UNIT_CONVERSION_INVALID_FACTOR,
} as const satisfies Record<Code, (typeof errors)[keyof typeof errors]>
