import { UnitConversionErrorCode } from "@avuny/contracts"
import type { ErrorMeta } from "@avuny/utils"

export { UnitConversionErrorCode }

export const unitConversionErrorsHttpMap = {
  UNIT_CONVERSION_NOT_FOUND: { statusCode: 404, responseMessage: "Unit conversion not found" },
  UNIT_CONVERSION_FORBIDDEN: {
    statusCode: 403,
    responseMessage: "You do not have access to this unit conversion",
  },
  UNIT_CONVERSION_UNIT_NOT_FOUND: { statusCode: 404, responseMessage: "Unit not found" },
  UNIT_CONVERSION_SAME_UNIT: {
    statusCode: 422,
    responseMessage: "A conversion needs two different units",
  },
  UNIT_CONVERSION_TYPE_MISMATCH: {
    statusCode: 422,
    responseMessage: "Both units must measure the same thing",
  },
  UNIT_CONVERSION_DUPLICATE: {
    statusCode: 409,
    responseMessage: "A conversion between these two units already exists",
  },
  UNIT_CONVERSION_INVALID_FACTOR: {
    statusCode: 422,
    responseMessage: "The factor must be a number greater than zero",
  },
} as const satisfies Record<UnitConversionErrorCode, ErrorMeta>
