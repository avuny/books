import {
  PlatformManagementErrorCode as Code,
  PlatformPlanErrorCode as PlanCode,
  PlatformOrganizationErrorCode,
  PaymentProviderErrorCode,
  PlatformJobErrorCode,
  PlatformSubscriptionErrorCode,
  PlatformPaymentErrorCode,
  PlatformTemplateErrorCode,
  PlatformUserErrorCode,
  PlatformSeedChangeErrorCode,
  PlatformSettingsErrorCode,
  PlatformSidebarOverrideErrorCode,
  PlatformModuleOverrideErrorCode,
  PlatformBusinessApplicationErrorCode,
  PlatformAppTypeErrorCode,
  SiteErrorCode as SiteCode,
} from "@avuny/contracts/platform-admin"
import { TranslationErrorCode } from "@avuny/contracts/translations"

/** HTTP mapping for admin and role management errors (A1-05). */
export const platformManagementErrorsHttpMap = {
  [Code.PERMISSION_DENIED]: {
    statusCode: 403,
    responseMessage: "You do not have the required permission",
  },
  [Code.ESCALATION_DENIED]: {
    statusCode: 403,
    responseMessage: "You cannot grant permissions you do not hold",
  },
  [Code.LAST_SUPER_ADMIN]: {
    statusCode: 409,
    responseMessage: "The last active super admin cannot be removed",
  },
  [Code.SELF_EDIT_DENIED]: {
    statusCode: 409,
    responseMessage: "You cannot change your own roles or disable yourself",
  },
  [Code.BUILTIN_ROLE_LOCKED]: {
    statusCode: 409,
    responseMessage: "Built-in roles can be viewed and cloned, not edited",
  },
  [Code.ADMIN_NOT_FOUND]: {
    statusCode: 404,
    responseMessage: "Admin not found",
  },
  [Code.ADMIN_NOT_ACTIVE]: {
    statusCode: 409,
    responseMessage: "Only an active admin can have the authenticator reset",
  },
  [Code.ROLE_NOT_FOUND]: {
    statusCode: 404,
    responseMessage: "Role not found",
  },
  [Code.ROLE_IN_USE]: {
    statusCode: 409,
    responseMessage: "Role is still assigned to at least one admin",
  },
  [Code.ROLE_KEY_TAKEN]: {
    statusCode: 409,
    responseMessage: "A role with this key already exists",
  },
  [Code.ADMIN_EXISTS]: {
    statusCode: 409,
    responseMessage: "An admin with this email already exists",
  },
  [Code.INVITE_PENDING]: {
    statusCode: 409,
    responseMessage: "A pending invite already exists for this email",
  },
  [Code.INVALID_ROLE_IDS]: {
    statusCode: 422,
    responseMessage: "Unknown role id",
  },
  [Code.INVALID_PERMISSIONS]: {
    statusCode: 422,
    responseMessage: "Unknown permission",
  },
} as const

/** HTTP mapping for plan configurator errors (A2-02). */
export const platformPlanErrorsHttpMap = {
  [PlanCode.MODULE_NOT_FOUND]: {
    statusCode: 404,
    responseMessage: "Module not found",
  },
  [PlanCode.PLAN_NOT_FOUND]: {
    statusCode: 404,
    responseMessage: "Plan not found",
  },
  [PlanCode.VERSION_NOT_FOUND]: {
    statusCode: 404,
    responseMessage: "Version not found",
  },
  [PlanCode.NO_DRAFT]: {
    statusCode: 409,
    responseMessage: "This plan has no draft",
  },
  [PlanCode.DRAFT_EXISTS]: {
    statusCode: 409,
    responseMessage: "This plan already has a draft",
  },
  [PlanCode.PLAN_INVALID]: {
    statusCode: 422,
    responseMessage: "The draft has problems",
  },
} as const

/** Translation-map refusals on override and catalog writes (#2073): all 422, nothing written. */
const translationErrorsHttpMap = {
  [TranslationErrorCode.TRANSLATION_MAP_INVALID]: {
    statusCode: 422,
    responseMessage: "The translation map is not valid",
  },
  [TranslationErrorCode.TRANSLATION_LOCALE_UNSUPPORTED]: {
    statusCode: 422,
    responseMessage: "That locale is not enabled for this field",
  },
  [TranslationErrorCode.TRANSLATION_VALUE_INVALID]: {
    statusCode: 422,
    responseMessage: "A translation value is not valid",
  },
  [TranslationErrorCode.TRANSLATION_BASE_LOCALE_INVALID]: {
    statusCode: 422,
    responseMessage: "The base locale belongs in the base field",
  },
} as const

/** HTTP mapping for sidebar override errors (A3-02). */
export const platformSidebarOverrideErrorsHttpMap = {
  ...translationErrorsHttpMap,
  [PlatformSidebarOverrideErrorCode.UNKNOWN_KEY]: {
    statusCode: 422,
    responseMessage: "That key is not in the registry",
  },
  [PlatformSidebarOverrideErrorCode.OVERRIDE_NOT_FOUND]: {
    statusCode: 404,
    responseMessage: "No override for that key",
  },
} as const

/** HTTP mapping for module display override errors (A3-02 follow-up). */
export const platformModuleOverrideErrorsHttpMap = {
  ...translationErrorsHttpMap,
  [PlatformModuleOverrideErrorCode.UNKNOWN_MODULE]: {
    statusCode: 422,
    responseMessage: "That key is not a module in the registry",
  },
  [PlatformModuleOverrideErrorCode.OVERRIDE_NOT_FOUND]: {
    statusCode: 404,
    responseMessage: "No override for that module",
  },
} as const

/** HTTP mapping for seed change request errors (A3-03). */
export const platformSeedChangeErrorsHttpMap = {
  [PlatformSeedChangeErrorCode.ROLE_NOT_FOUND]: {
    statusCode: 404,
    responseMessage: "That built-in role does not exist in code",
  },
  [PlatformSeedChangeErrorCode.CHANGE_INVALID]: {
    statusCode: 422,
    responseMessage: "The change does not fit the registry or the role",
  },
  [PlatformSeedChangeErrorCode.REQUEST_NOT_FOUND]: {
    statusCode: 404,
    responseMessage: "Change request not found",
  },
  [PlatformSeedChangeErrorCode.REQUEST_CLOSED]: {
    statusCode: 409,
    responseMessage: "This change request is closed",
  },
} as const

/** HTTP mapping for organization screens (A4-01). */
export const platformOrganizationErrorsHttpMap = {
  [PlatformOrganizationErrorCode.ORGANIZATION_NOT_FOUND]: {
    statusCode: 404,
    responseMessage: "Organization not found",
  },
  [PlatformOrganizationErrorCode.INVALID_CURSOR]: {
    statusCode: 422,
    responseMessage: "Invalid cursor",
  },
  [PlatformOrganizationErrorCode.PLAN_NOT_FOUND]: {
    statusCode: 404,
    responseMessage: "Plan not found",
  },
  [PlatformOrganizationErrorCode.PLAN_NOT_PUBLISHED]: {
    statusCode: 409,
    responseMessage: "That plan has no published version",
  },
  [PlatformOrganizationErrorCode.ALREADY_ON_PLAN]: {
    statusCode: 409,
    responseMessage: "The organization is already on that plan",
  },
  [PlatformOrganizationErrorCode.NO_TRIAL]: {
    statusCode: 409,
    responseMessage: "The organization has no running trial",
  },
  [PlatformOrganizationErrorCode.ENTITLEMENT_KEY_UNKNOWN]: {
    statusCode: 422,
    responseMessage: "Unknown entitlement key",
  },
  [PlatformOrganizationErrorCode.OVERRIDE_NOT_FOUND]: {
    statusCode: 404,
    responseMessage: "No such override",
  },
  [PlatformOrganizationErrorCode.REASON_INVALID]: {
    statusCode: 422,
    responseMessage: "A reason is required (up to the allowed length)",
  },
  [PlatformOrganizationErrorCode.TRANSITION_FAILED]: {
    statusCode: 409,
    responseMessage:
      "The subscription could not change state, nothing was changed",
  },
  [PlatformOrganizationErrorCode.DAYS_INVALID]: {
    statusCode: 422,
    responseMessage: "Days must be a whole number from 1 to 90",
  },
  [PlatformOrganizationErrorCode.OVERRIDE_REASON_INVALID]: {
    statusCode: 422,
    responseMessage: "A reason is required (up to the allowed length)",
  },
  [PlatformOrganizationErrorCode.OVERRIDE_VALUE_INVALID]: {
    statusCode: 422,
    responseMessage: "The value does not fit this key",
  },
  [PlatformOrganizationErrorCode.OVERRIDE_EXPIRED]: {
    statusCode: 422,
    responseMessage: "The expiry is already in the past",
  },
  [PlatformOrganizationErrorCode.ALREADY_SUBSCRIBED]: {
    statusCode: 409,
    responseMessage: "The organization already has a live subscription",
  },
  [PlatformOrganizationErrorCode.ORGANIZATION_SUSPENDED]: {
    statusCode: 409,
    responseMessage: "The organization is already suspended",
  },
  [PlatformOrganizationErrorCode.ORGANIZATION_NOT_SUSPENDED]: {
    statusCode: 409,
    responseMessage: "The organization is not suspended",
  },
  [PlatformOrganizationErrorCode.ORGANIZATION_CLOSED]: {
    statusCode: 409,
    responseMessage: "The organization is closed",
  },
} as const

/** HTTP mapping for tenant user screens (A4-03). */
export const platformUserErrorsHttpMap = {
  [PlatformUserErrorCode.USER_NOT_FOUND]: {
    statusCode: 404,
    responseMessage: "User not found",
  },
  [PlatformUserErrorCode.INVALID_CURSOR]: {
    statusCode: 422,
    responseMessage: "Invalid cursor",
  },
  [PlatformUserErrorCode.ALREADY_DISABLED]: {
    statusCode: 409,
    responseMessage: "This user is already disabled",
  },
  [PlatformUserErrorCode.NOT_DISABLED]: {
    statusCode: 409,
    responseMessage: "This user is not disabled",
  },
  [PlatformUserErrorCode.PROTECTED_USER]: {
    statusCode: 403,
    responseMessage: "This user cannot be disabled from the panel",
  },
} as const

/** HTTP mapping for payment gateways (A5-04). */
export const paymentProviderErrorsHttpMap = {
  [PaymentProviderErrorCode.PROVIDER_NOT_FOUND]: {
    statusCode: 404,
    responseMessage: "Payment gateway not found",
  },
  [PaymentProviderErrorCode.PROVIDER_EXISTS]: {
    statusCode: 409,
    responseMessage: "This gateway already exists for that environment",
  },
} as const

/** HTTP mapping for scheduled jobs (A6-04). */
export const platformJobErrorsHttpMap = {
  [PlatformJobErrorCode.JOB_NOT_FOUND]: {
    statusCode: 404,
    responseMessage: "Job not found",
  },
  [PlatformJobErrorCode.JOB_BAD_SCHEDULE]: {
    statusCode: 422,
    responseMessage:
      "Schedule must be a valid cron expression, at least 5 minutes apart",
  },
  [PlatformJobErrorCode.JOB_BAD_PARAMS]: {
    statusCode: 422,
    responseMessage: "Parameters are not valid for this job",
  },
} as const

/** HTTP mapping for subscriptions (A4-04). */
export const platformSubscriptionErrorsHttpMap = {
  [PlatformSubscriptionErrorCode.SUBSCRIPTION_NOT_FOUND]: {
    statusCode: 404,
    responseMessage: "Subscription not found",
  },
  [PlatformSubscriptionErrorCode.PLAN_NOT_FOUND]: {
    statusCode: 404,
    responseMessage: "Plan not found",
  },
  [PlatformSubscriptionErrorCode.SUBSCRIPTION_NOT_LIVE]: {
    statusCode: 409,
    responseMessage: "This subscription is no longer live",
  },
  [PlatformSubscriptionErrorCode.NOTHING_TO_RESUME]: {
    statusCode: 409,
    responseMessage: "This subscription is not set to cancel",
  },
  [PlatformSubscriptionErrorCode.ALREADY_ON_PLAN]: {
    statusCode: 409,
    responseMessage: "Already on that plan",
  },
  [PlatformSubscriptionErrorCode.INVALID_TRANSITION]: {
    statusCode: 409,
    responseMessage: "That change is not allowed in the current state",
  },
  [PlatformSubscriptionErrorCode.PLAN_NOT_PUBLISHED]: {
    statusCode: 422,
    responseMessage: "That plan has no published version",
  },
} as const

/** HTTP mapping for notification templates (A6-03). */
export const platformTemplateErrorsHttpMap = {
  [PlatformTemplateErrorCode.TEMPLATE_NOT_FOUND]: {
    statusCode: 404,
    responseMessage: "Template not found",
  },
  [PlatformTemplateErrorCode.TEMPLATE_BAD_VARIABLE]: {
    statusCode: 422,
    responseMessage: "The text uses a variable this template does not allow",
  },
  [PlatformTemplateErrorCode.TEMPLATE_SEND_FAILED]: {
    statusCode: 409,
    responseMessage: "The message could not be sent",
  },
} as const

/** HTTP mapping for payment review (A5-02). */
export const platformPaymentErrorsHttpMap = {
  [PlatformPaymentErrorCode.INVALID_CURSOR]: {
    statusCode: 422,
    responseMessage: "Invalid cursor",
  },
  [PlatformPaymentErrorCode.PAYMENT_NOT_FOUND]: {
    statusCode: 404,
    responseMessage: "Payment not found",
  },
  [PlatformPaymentErrorCode.PAYMENT_NOT_PENDING]: {
    statusCode: 409,
    responseMessage: "This payment was already reviewed",
  },
  [PlatformPaymentErrorCode.INVOICE_NOT_OPEN]: {
    statusCode: 409,
    responseMessage: "The invoice is no longer open",
  },
  [PlatformPaymentErrorCode.INVOICE_NOT_FOUND]: {
    statusCode: 404,
    responseMessage: "Invoice not found",
  },
  [PlatformPaymentErrorCode.INVOICE_HAS_PENDING_PAYMENT]: {
    statusCode: 409,
    responseMessage:
      "A payment is waiting for review on this invoice. Reject or confirm it first",
  },
  [PlatformPaymentErrorCode.BANK_DETAILS_INVALID]: {
    statusCode: 422,
    responseMessage: "Bank details are not valid",
  },
  [PlatformPaymentErrorCode.PAYMENT_NOT_REFUNDABLE]: {
    statusCode: 409,
    responseMessage: "Only a succeeded payment can be refunded",
  },
  [PlatformPaymentErrorCode.EVENT_NOT_FOUND]: {
    statusCode: 404,
    responseMessage: "Event not found",
  },
  [PlatformPaymentErrorCode.EVENT_NOT_REPLAYABLE]: {
    statusCode: 409,
    responseMessage: "Only a failed or unmatched event can be replayed",
  },
  [PlatformPaymentErrorCode.REFUND_KEY_REUSED]: {
    statusCode: 409,
    responseMessage: "This key was already used for a different refund",
  },
  [PlatformPaymentErrorCode.REFUND_AMOUNT_INVALID]: {
    statusCode: 422,
    responseMessage: "The refund amount is not within what is still refundable",
  },
  [PlatformPaymentErrorCode.PAYMENT_CURRENCY_MISMATCH]: {
    statusCode: 422,
    responseMessage: "Payment currency does not match the invoice",
  },
} as const

/** HTTP mapping for the Business Application editor (#733). */
export const platformBusinessApplicationErrorsHttpMap = {
  ...translationErrorsHttpMap,
  [PlatformBusinessApplicationErrorCode.APPLICATION_NOT_FOUND]: {
    statusCode: 404,
    responseMessage: "Business Application not found",
  },
  [PlatformBusinessApplicationErrorCode.APPLICATION_KEY_TAKEN]: {
    statusCode: 409,
    responseMessage: "An application with this key already exists",
  },
  [PlatformBusinessApplicationErrorCode.APPLICATION_RETIRED]: {
    statusCode: 409,
    responseMessage: "A retired application cannot be edited",
  },
  [PlatformBusinessApplicationErrorCode.VERSION_NOT_FOUND]: {
    statusCode: 404,
    responseMessage: "Version not found",
  },
  [PlatformBusinessApplicationErrorCode.NO_EDITABLE_DRAFT]: {
    statusCode: 409,
    responseMessage: "No editable draft exists",
  },
  [PlatformBusinessApplicationErrorCode.VERSION_NOT_DRAFT]: {
    statusCode: 409,
    responseMessage: "The version is not an editable draft",
  },
  [PlatformBusinessApplicationErrorCode.VERSION_NOT_PUBLISHED]: {
    statusCode: 409,
    responseMessage: "Only a published version can be retired",
  },
  [PlatformBusinessApplicationErrorCode.REVERT_SOURCE_NOT_PUBLISHED]: {
    statusCode: 409,
    responseMessage: "Only a published or retired version can be reverted to",
  },
  [PlatformBusinessApplicationErrorCode.DRAFT_EXISTS]: {
    statusCode: 409,
    responseMessage:
      "A draft already exists; publish or edit it before reverting",
  },
  [PlatformBusinessApplicationErrorCode.CATALOG_SNAPSHOT_MISSING]: {
    statusCode: 409,
    responseMessage:
      "No current catalog snapshot exists; run the app catalog seed",
  },
  [PlatformBusinessApplicationErrorCode.MODE_NOT_FOUND]: {
    statusCode: 404,
    responseMessage: "Mode not found",
  },
  [PlatformBusinessApplicationErrorCode.MODE_KEY_TAKEN]: {
    statusCode: 409,
    responseMessage: "A mode with this key already exists",
  },
  [PlatformBusinessApplicationErrorCode.MODE_KEY_RETIRED]: {
    statusCode: 409,
    responseMessage: "A retired mode key cannot be reused",
  },
  [PlatformBusinessApplicationErrorCode.SECTION_NOT_FOUND]: {
    statusCode: 404,
    responseMessage: "Section not found",
  },
  [PlatformBusinessApplicationErrorCode.SECTION_KEY_TAKEN]: {
    statusCode: 409,
    responseMessage: "A section with this key already exists",
  },
  [PlatformBusinessApplicationErrorCode.ORGANIZATION_NOT_FOUND]: {
    statusCode: 404,
    responseMessage: "Organization not found",
  },
  [PlatformBusinessApplicationErrorCode.APPLICATION_NOT_ASSIGNABLE]: {
    statusCode: 409,
    responseMessage: "Only an active application can be assigned",
  },
  [PlatformBusinessApplicationErrorCode.ORG_ASSIGNMENT_NOT_FOUND]: {
    statusCode: 404,
    responseMessage:
      "The organization has no active assignment for this application",
  },
  [PlatformBusinessApplicationErrorCode.PRIMARY_REQUIRED]: {
    statusCode: 409,
    responseMessage:
      "Choose another primary application before removing the primary",
  },
  [PlatformBusinessApplicationErrorCode.GENERAL_BUSINESS_NOT_PUBLISHED]: {
    statusCode: 409,
    responseMessage:
      "The General Business application has no published version",
  },
  [PlatformBusinessApplicationErrorCode.NO_PREVIOUS_PIN]: {
    statusCode: 409,
    responseMessage: "The assignment has no previous version to roll back to",
  },
  [PlatformBusinessApplicationErrorCode.ASSIGNMENT_NOT_FOUND]: {
    statusCode: 404,
    responseMessage: "Assignment not found",
  },
  [PlatformBusinessApplicationErrorCode.UNKNOWN_MODULE_KEY]: {
    statusCode: 422,
    responseMessage: "Unknown catalog module key",
  },
  [PlatformBusinessApplicationErrorCode.MODULE_NOT_IN_ALLOW_LIST]: {
    statusCode: 422,
    responseMessage: "The module is outside the application allow-list",
  },
  [PlatformBusinessApplicationErrorCode.UNKNOWN_WIDGET_KEY]: {
    statusCode: 422,
    responseMessage: "Unknown catalog widget key",
  },
  [PlatformBusinessApplicationErrorCode.WIDGET_SIZE_UNSUPPORTED]: {
    statusCode: 422,
    responseMessage: "The widget does not support this size",
  },
  [PlatformBusinessApplicationErrorCode.PUBLISH_VALIDATION_FAILED]: {
    statusCode: 422,
    responseMessage: "Publish validation failed",
  },
  // #1772: a refusal, not a fault. Without this entry `handleResult` finds no mapping and answers
  // 500 with a domain code in the body, which tells the admin app to retry something that will
  // never succeed. The map is typed Partial, so nothing else here would have failed.
  [PlatformBusinessApplicationErrorCode.APPLICATION_TYPE_MISMATCH]: {
    statusCode: 409,
    responseMessage:
      "The application belongs to another app type than the organisation",
  },
  [PlatformBusinessApplicationErrorCode.APP_TYPE_NOT_FOUND]: {
    statusCode: 404,
    responseMessage: "App type not found",
  },
  [PlatformBusinessApplicationErrorCode.APP_TYPE_INACTIVE]: {
    statusCode: 409,
    responseMessage: "An inactive app type cannot be given to an application",
  },
} as const

/**
 * HTTP mapping for app types (#1772).
 *
 * The 409s each name a state the admin has to change first, and none is a server fault: without
 * an entry here `handleResult` would answer 500 with a domain code in the body.
 */
export const platformAppTypeErrorsHttpMap = {
  ...translationErrorsHttpMap,
  [PlatformAppTypeErrorCode.APP_TYPE_NOT_FOUND]: {
    statusCode: 404,
    responseMessage: "App type not found",
  },
  [PlatformAppTypeErrorCode.APP_TYPE_CODE_TAKEN]: {
    statusCode: 409,
    responseMessage: "An app type with this key already exists",
  },
  [PlatformAppTypeErrorCode.APP_TYPE_INACTIVE]: {
    statusCode: 409,
    responseMessage: "An inactive app type cannot be given to an organisation",
  },
  [PlatformAppTypeErrorCode.APPLICATION_TYPE_MISMATCH]: {
    statusCode: 409,
    responseMessage:
      "The application belongs to another app type than the organisation",
  },
  [PlatformAppTypeErrorCode.ORGANIZATION_TYPE_CHANGE_UNDEFINED]: {
    statusCode: 409,
    responseMessage:
      "This organisation already carries a business application, and changing its app type is not defined yet",
  },
  [PlatformAppTypeErrorCode.ORGANIZATION_NOT_FOUND]: {
    statusCode: 404,
    responseMessage: "Organization not found",
  },
} as const

/** HTTP mapping for landing content errors (A8-01c). */
export const platformSiteErrorsHttpMap = {
  [SiteCode.PAGE_NOT_FOUND]: {
    statusCode: 404,
    responseMessage: "Page not found",
  },
  [SiteCode.BLOCK_NOT_FOUND]: {
    statusCode: 404,
    responseMessage: "Block not found",
  },
  [SiteCode.SETTINGS_NOT_FOUND]: {
    statusCode: 404,
    responseMessage: "Settings document not found",
  },
  [SiteCode.PAGE_KEY_TAKEN]: {
    statusCode: 409,
    responseMessage: "A page with this key already exists",
  },
  [SiteCode.MATRIX_KEY_DUPLICATE]: {
    statusCode: 409,
    responseMessage: "A catalog key appears more than once",
  },
  [SiteCode.BLOCK_TYPE_UNKNOWN]: {
    statusCode: 422,
    responseMessage: "Unknown block type",
  },
  [SiteCode.BLOCK_DATA_INVALID]: {
    statusCode: 422,
    responseMessage: "The block data does not match its type",
  },
  [SiteCode.PUBLISH_VALIDATION_FAILED]: {
    statusCode: 422,
    responseMessage:
      "The site cannot be published until these issues are fixed",
  },
  [SiteCode.VERSION_NOT_FOUND]: {
    statusCode: 404,
    responseMessage: "Content version not found",
  },
  [SiteCode.VERSION_NOT_ROLLBACKABLE]: {
    statusCode: 409,
    responseMessage: "Only a published snapshot can be rolled back to",
  },
  [SiteCode.NO_PUBLISHED_VERSION]: {
    statusCode: 409,
    responseMessage: "The site has never been published",
  },
  [SiteCode.PUBLISH_CONFLICT]: {
    statusCode: 409,
    responseMessage:
      "Another publish or rollback finished first; reload and try again",
  },
  [SiteCode.NOT_PUBLISHED]: {
    statusCode: 404,
    responseMessage: "The site has not been published yet",
  },
  // Media (A8-01b-1). This map's status set is 403/404/409/422 by its type, so an oversized file
  // is a 422 like any other invalid body. The one case that is not the caller's fault, no bucket
  // bound to the Worker, is answered as a 503 by the route itself rather than through this map.
  [SiteCode.MEDIA_NOT_FOUND]: {
    statusCode: 404,
    responseMessage: "Image not found",
  },
  [SiteCode.MEDIA_TYPE_UNSUPPORTED]: {
    statusCode: 422,
    responseMessage:
      "Only png, jpeg, webp, avif and safe svg images are accepted",
  },
  [SiteCode.MEDIA_TOO_LARGE]: {
    statusCode: 422,
    responseMessage: "The image is larger than the upload limit",
  },
  [SiteCode.MEDIA_IMAGE_UNREADABLE]: {
    statusCode: 422,
    responseMessage: "The image's width and height could not be read",
  },
  [SiteCode.MEDIA_ALT_INVALID]: {
    statusCode: 422,
    responseMessage: "The alt text is not valid",
  },
  [SiteCode.MEDIA_STORE_UNAVAILABLE]: {
    statusCode: 422,
    responseMessage: "No media bucket is configured for this environment",
  },
} as const

/** HTTP mapping for platform settings (#1088). */
export const platformSettingsErrorsHttpMap = {
  [PlatformSettingsErrorCode.PLAN_NOT_FOUND]: {
    statusCode: 404,
    responseMessage: "No plan carries that code",
  },
} as const
