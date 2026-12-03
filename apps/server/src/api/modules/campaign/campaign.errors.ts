import { CampaignErrorCode } from "@avuny/contracts/campaign"
import type { ErrorMeta } from "@avuny/utils"

export { CampaignErrorCode }

/**
 * HTTP metadata for every Campaign domain error (SPEC §6.5). Statuses
 * follow the contracts SPEC error table: CRM_CAMPAIGN_NOT_ATTRIBUTABLE
 * is 409, CRM_CAMPAIGN_RECIPIENT_REQUIRED / _INVALID /
 * CRM_CAMPAIGN_COST_INVALID are 422, CRM_CAMPAIGN_FROZEN /
 * CRM_CAMPAIGN_RECIPIENT_DUPLICATE / CRM_INVALID_TRANSITION are 409.
 */
export const campaignErrorsHttpMap = {
  CRM_CAMPAIGN_NOT_FOUND: {
    statusCode: 404,
    responseMessage: "Campaign not found",
  },
  CRM_CAMPAIGN_NOT_ATTRIBUTABLE: {
    statusCode: 409,
    responseMessage:
      "Leads cannot be attributed to this campaign: it does not exist or is completed or cancelled",
  },
  CRM_CAMPAIGN_RECIPIENT_REQUIRED: {
    statusCode: 422,
    responseMessage:
      "Enrol exactly one addressee: a lead or a converted customer",
  },
  CRM_CAMPAIGN_RECIPIENT_INVALID: {
    statusCode: 422,
    responseMessage:
      "The recipient does not exist, or is not a lead or a converted customer",
  },
  CRM_CAMPAIGN_RECIPIENT_DUPLICATE: {
    statusCode: 409,
    responseMessage: "This addressee is already a recipient of the campaign",
  },
  CRM_CAMPAIGN_FROZEN: {
    statusCode: 409,
    responseMessage:
      "This campaign is completed or cancelled, so its recipient list cannot change",
  },
  CRM_CAMPAIGN_COST_INVALID: {
    statusCode: 422,
    responseMessage:
      "The campaign cost is invalid: cost and currency must be supplied together, and the cost cannot be negative",
  },
  CRM_INVALID_TRANSITION: {
    statusCode: 409,
    responseMessage: "This status change is not allowed for the campaign",
  },
  CRM_MODULE_DISABLED: {
    statusCode: 403,
    responseMessage: "CRM is disabled for this organization",
  },
  CRM_CAMPAIGN_LIMIT_REACHED: {
    statusCode: 403,
    responseMessage: "Monthly campaign limit reached for your plan",
  },
} as const satisfies Record<CampaignErrorCode, ErrorMeta>
