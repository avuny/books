import { LeadErrorCode } from "@avuny/contracts/lead"
import type { ErrorMeta } from "@avuny/utils"

export { LeadErrorCode }

/**
 * HTTP metadata for every Lead domain error (SPEC §6.5). Statuses follow
 * the contracts SPEC error table: CRM_PARTY_ROLE_NOT_ACTIVE is 422 and
 * CRM_DISQUALIFY_REASON_REQUIRED is 422.
 */
export const leadErrorsHttpMap = {
  CRM_LEAD_NOT_FOUND: { statusCode: 404, responseMessage: "Lead not found" },
  CRM_INVALID_TRANSITION: {
    statusCode: 409,
    responseMessage: "This status change is not allowed for the lead",
  },
  CRM_LEAD_ALREADY_CONVERTED: {
    statusCode: 409,
    responseMessage: "This lead has already been converted to a customer",
  },
  CRM_CONVERSION_REQUIRES_QUALIFIED: {
    statusCode: 409,
    responseMessage: "Only a qualified lead can be converted to a customer",
  },
  CRM_PARTY_ROLE_NOT_ACTIVE: {
    statusCode: 422,
    responseMessage: "The linked customer is no longer active",
  },
  CRM_PARTY_NOT_FOUND: {
    statusCode: 404,
    responseMessage: "The linked customer could not be found",
  },
  CRM_DISQUALIFY_REASON_REQUIRED: {
    statusCode: 422,
    responseMessage: "A reason is required to disqualify a lead",
  },
  CRM_MODULE_DISABLED: {
    statusCode: 403,
    responseMessage: "CRM is disabled for this organization",
  },
} as const satisfies Record<LeadErrorCode, ErrorMeta>
