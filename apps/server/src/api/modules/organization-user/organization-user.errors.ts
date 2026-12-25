import { OrganizationUserErrorCode } from "@avuny/contracts"
import type { ErrorMeta } from "@avuny/utils"

export { OrganizationUserErrorCode }

export const organizationUserErrorsHttpMap = {
  ORGANIZATION_USER_NOT_FOUND: {
    statusCode: 404,
    responseMessage: "Member not found",
  },
  ORGANIZATION_USER_FORBIDDEN: {
    statusCode: 403,
    responseMessage: "You are not allowed to perform this action",
  },
  ORGANIZATION_USER_USERNAME_TAKEN: {
    statusCode: 409,
    responseMessage: "This username is already used in the organization",
  },
  ORGANIZATION_USER_OWNER_PROTECTED: {
    statusCode: 409,
    responseMessage: "The owner cannot be changed this way",
  },
  ORGANIZATION_USER_SELF_ACTION_NOT_ALLOWED: {
    statusCode: 409,
    responseMessage: "You cannot do this to your own membership",
  },
  ORGANIZATION_USER_LIMIT_REACHED: {
    statusCode: 409,
    responseMessage: "The user limit for this member type has been reached",
  },
  ORGANIZATION_USER_INVALID_OWNER_TARGET: {
    statusCode: 409,
    responseMessage: "The new owner must be an active managed member",
  },
  ORGANIZATION_USER_CONFIRMATION_MISMATCH: {
    statusCode: 422,
    responseMessage: "The confirmation code does not match",
  },
  ORGANIZATION_USER_POS_PIN_NOT_ELIGIBLE: {
    statusCode: 403,
    responseMessage: "This membership is not eligible to enroll a POS PIN",
  },
  ORGANIZATION_USER_POS_PIN_ALREADY_ENROLLED: {
    statusCode: 409,
    responseMessage: "A POS PIN is already enrolled for this membership",
  },
  ORGANIZATION_USER_POS_PIN_NOT_ENROLLED: {
    statusCode: 409,
    responseMessage: "No active POS PIN is enrolled for this membership",
  },
  ORGANIZATION_USER_POS_PIN_INVALID: {
    statusCode: 401,
    responseMessage: "The POS PIN is incorrect",
  },
  ORGANIZATION_USER_POS_PIN_LOCKED: {
    statusCode: 423,
    responseMessage: "Too many failed POS PIN attempts. Please try again later",
  },
  ORGANIZATION_USER_POS_PIN_ORG_THROTTLED: {
    statusCode: 429,
    responseMessage:
      "Too many failed POS PIN attempts in this organization. Please try again later",
  },
  ORGANIZATION_USER_POS_PIN_INACTIVE_MEMBER: {
    statusCode: 403,
    responseMessage:
      "Inactive memberships or suspended accounts cannot use a POS PIN",
  },
  ORGANIZATION_USER_POS_PIN_PORTAL_NOT_ALLOWED: {
    statusCode: 403,
    responseMessage: "Portal memberships cannot enroll a POS PIN",
  },
  ORGANIZATION_USER_POS_PIN_PEPPER_ROTATED: {
    statusCode: 409,
    responseMessage:
      "This POS PIN was set under a different security key and must be reset by an administrator",
  },
  ORGANIZATION_USER_POS_PIN_ITERATIONS_UNSUPPORTED: {
    statusCode: 409,
    responseMessage:
      "This POS PIN was set with outdated security parameters and must be reset by an administrator",
  },
} as const satisfies Record<OrganizationUserErrorCode, ErrorMeta>
