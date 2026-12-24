import { PlatformTaxErrorCode } from "@avuny/contracts/platform-admin"

/** HTTP mapping for the back-office tax view (#1266). */
export const platformTaxErrorsHttpMap = {
  [PlatformTaxErrorCode.ORGANIZATION_NOT_FOUND]: {
    statusCode: 404,
    responseMessage: "Organization not found",
  },
  [PlatformTaxErrorCode.TAX_CODE_NOT_FOUND]: {
    statusCode: 404,
    responseMessage: "Tax code not found",
  },
} as const
