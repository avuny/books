/**
 * Email error codes (SPEC §6.6). HTTP mapping lives with the server
 * routes (EMAIL-P2/P3); the codes and their en/ar copy live here.
 * CRM_MODULE_DISABLED is the existing CRM gate error (EMAIL-R9),
 * repeated here because the campaign send path returns it — the same
 * reason the campaign contracts carry it.
 */
export const EmailErrorCode = {
  EMAIL_NOT_CONFIGURED: "EMAIL_NOT_CONFIGURED",
  EMAIL_CAMPAIGN_NOT_SENDABLE: "EMAIL_CAMPAIGN_NOT_SENDABLE",
  EMAIL_NO_RECIPIENTS: "EMAIL_NO_RECIPIENTS",
  EMAIL_SEND_QUOTA_EXCEEDED: "EMAIL_SEND_QUOTA_EXCEEDED",
  EMAIL_INVALID_CONTENT: "EMAIL_INVALID_CONTENT",
  EMAIL_INVALID_ADDRESS: "EMAIL_INVALID_ADDRESS",
  EMAIL_SUPPRESSION_NOT_FOUND: "EMAIL_SUPPRESSION_NOT_FOUND",
  EMAIL_SUPPRESSION_GLOBAL: "EMAIL_SUPPRESSION_GLOBAL",
  EMAIL_CONSENT_NOT_FOUND: "EMAIL_CONSENT_NOT_FOUND",
  EMAIL_UNSUBSCRIBE_TOKEN_INVALID: "EMAIL_UNSUBSCRIBE_TOKEN_INVALID",
  CRM_MODULE_DISABLED: "CRM_MODULE_DISABLED",
} as const

export type EmailErrorCode = (typeof EmailErrorCode)[keyof typeof EmailErrorCode]
