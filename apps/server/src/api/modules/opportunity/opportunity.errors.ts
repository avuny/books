import { OpportunityErrorCode } from "@avuny/contracts/opportunity"
import type { ErrorMeta } from "@avuny/utils"

export { OpportunityErrorCode }

/**
 * HTTP metadata for every Opportunity domain error (SPEC §6.5). Statuses
 * follow the contracts SPEC error table: CRM_PARTY_ROLE_NOT_ACTIVE is
 * 422, CRM_LOST_REASON_REQUIRED is 422, CRM_INVALID_TRANSITION and
 * CRM_WIN_REQUIRES_CONVERTED_PARTY are 409.
 */
export const opportunityErrorsHttpMap = {
  CRM_OPPORTUNITY_NOT_FOUND: {
    statusCode: 404,
    responseMessage: "Deal not found",
  },
  CRM_INVALID_TRANSITION: {
    statusCode: 409,
    responseMessage: "This stage change is not allowed for the deal",
  },
  CRM_WIN_REQUIRES_CONVERTED_PARTY: {
    statusCode: 409,
    responseMessage: "Only a deal with a converted customer can be won",
  },
  CRM_LOST_REASON_REQUIRED: {
    statusCode: 422,
    responseMessage: "A reason is required to lose a deal",
  },
  CRM_PARTY_ROLE_NOT_ACTIVE: {
    statusCode: 422,
    responseMessage: "The linked customer is no longer active",
  },
  CRM_PARTY_NOT_FOUND: {
    statusCode: 404,
    responseMessage: "The linked customer could not be found",
  },
  CRM_AMOUNT_INVALID: {
    statusCode: 422,
    responseMessage: "The amount is invalid",
  },
  CRM_LEAD_NOT_FOUND: {
    statusCode: 404,
    responseMessage: "Lead not found",
  },
  CRM_MODULE_DISABLED: {
    statusCode: 403,
    responseMessage: "CRM is disabled for this organization",
  },
} as const satisfies Record<OpportunityErrorCode, ErrorMeta>
