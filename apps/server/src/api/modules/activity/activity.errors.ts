import { ActivityErrorCode } from "@avuny/contracts/activity"
import type { ErrorMeta } from "@avuny/utils"

export { ActivityErrorCode }

/**
 * HTTP metadata for every Activity domain error (SPEC §6.5).
 */
export const activityErrorsHttpMap = {
  CRM_ACTIVITY_NOT_FOUND: {
    statusCode: 404,
    responseMessage: "Activity not found",
  },
  CRM_ACTIVITY_PARENT_REQUIRED: {
    statusCode: 422,
    responseMessage: "An activity needs exactly one lead or deal",
  },
  CRM_ACTIVITY_DUE_REQUIRED: {
    statusCode: 422,
    responseMessage: "A follow-up task needs a due date",
  },
  CRM_ACTIVITY_IMMUTABLE_FIELD: {
    statusCode: 422,
    responseMessage: "The lead, deal, or type of an activity cannot change",
  },
  CRM_INVALID_TRANSITION: {
    statusCode: 409,
    responseMessage: "This change is not allowed for the activity",
  },
  CRM_LEAD_NOT_FOUND: { statusCode: 404, responseMessage: "Lead not found" },
  CRM_OPPORTUNITY_NOT_FOUND: {
    statusCode: 404,
    responseMessage: "Deal not found",
  },
  CRM_MODULE_DISABLED: {
    statusCode: 403,
    responseMessage: "CRM is disabled for this organization",
  },
} as const satisfies Record<ActivityErrorCode, ErrorMeta>
