/**
 * Email phase-2 contracts vocabulary (docs/modules/email/SPEC.md).
 * Platform-owned marketing-email infrastructure; CRM campaign is the
 * first consumer. Status/reason/source values are the exact strings the
 * P1-02 schema CHECKs will enforce — change them only with the SPEC.
 */

// Send batch lifecycle (SPEC §3.1): QUEUED → SENDING → SENT, with
// FAILED and CANCELLED as terminal alternatives.
export const EMAIL_SEND_STATUSES = [
  "QUEUED",
  "SENDING",
  "SENT",
  "FAILED",
  "CANCELLED",
] as const
export type EmailSendStatus = (typeof EMAIL_SEND_STATUSES)[number]

// Send recipient delivery state (SPEC §3.2). SENDING is the worker's
// per-recipient claim state (SPEC §5.7: QUEUED → SENDING claim so two
// workers never dispatch the same recipient twice).
export const EMAIL_RECIPIENT_STATUSES = [
  "QUEUED",
  "SENDING",
  "SENT",
  "DELIVERED",
  "SUPPRESSED",
  "SKIPPED",
  "FAILED",
  "BOUNCED",
  "COMPLAINED",
  "UNSUBSCRIBED",
] as const
export type EmailRecipientStatus = (typeof EMAIL_RECIPIENT_STATUSES)[number]

// Why a recipient was not dispatched (SPEC §5.2 skip_reason).
export const EMAIL_RECIPIENT_SKIP_REASONS = [
  "NO_ADDRESS",
  "DUPLICATE",
  "BATCH_CANCELLED",
  "SUPPRESSED",
  "NO_CONSENT",
] as const
export type EmailRecipientSkipReason =
  (typeof EMAIL_RECIPIENT_SKIP_REASONS)[number]

// Consent (SPEC §3.3, §5.4): one row per (organization, address).
export const EMAIL_CONSENT_STATUSES = ["GRANTED", "WITHDRAWN"] as const
export type EmailConsentStatus = (typeof EMAIL_CONSENT_STATUSES)[number]

export const EMAIL_CONSENT_SOURCES = [
  "LEAD_CAPTURE",
  "PARTY_RECORD",
  "MANUAL",
  "IMPORT",
  "UNSUBSCRIBE",
] as const
export type EmailConsentSource = (typeof EMAIL_CONSENT_SOURCES)[number]

// Suppression (SPEC §5.3, D-EMAIL-6): unsubscribe/manual entries are
// per-organization; hard bounce and spam complaint are platform-global.
export const EMAIL_SUPPRESSION_REASONS = [
  "UNSUBSCRIBE",
  "HARD_BOUNCE",
  "SPAM_COMPLAINT",
  "MANUAL",
] as const
export type EmailSuppressionReason =
  (typeof EMAIL_SUPPRESSION_REASONS)[number]

export const EMAIL_SUPPRESSION_SOURCES = [
  "UNSUBSCRIBE_LINK",
  "PROVIDER_WEBHOOK",
  "MANUAL",
  "IMPORT",
] as const
export type EmailSuppressionSource =
  (typeof EMAIL_SUPPRESSION_SOURCES)[number]

// Derived from organization_id being null (platform-global) or set;
// not a stored column.
export const EMAIL_SUPPRESSION_SCOPES = ["ORGANIZATION", "PLATFORM"] as const
export type EmailSuppressionScope = (typeof EMAIL_SUPPRESSION_SCOPES)[number]

// Provider webhook event types (SPEC §5.5). OPENED/CLICKED exist in the
// vocabulary and schema from day one; tracking is deferred (D-EMAIL-8).
export const EMAIL_DELIVERY_EVENT_TYPES = [
  "DELIVERED",
  "BOUNCED",
  "COMPLAINED",
  "OPENED",
  "CLICKED",
  "UNSUBSCRIBED",
] as const
export type EmailDeliveryEventType =
  (typeof EMAIL_DELIVERY_EVENT_TYPES)[number]

// Send source modules (SPEC §5.1): first consumer is the CRM campaign.
// Future consumers add values, never reuse.
export const EMAIL_SOURCE_MODULES = ["crm_campaign"] as const
export type EmailSourceModule = (typeof EMAIL_SOURCE_MODULES)[number]

// Merge fields allowed in content (SPEC §6.4). unsubscribe_url is
// system-injected: mandatory in HTML, appended automatically to text.
export const EMAIL_MERGE_FIELDS = [
  "first_name",
  "company",
  "unsubscribe_url",
] as const
export type EmailMergeField = (typeof EMAIL_MERGE_FIELDS)[number]

// Audit events (SPEC EMAIL-R10). Plain strings until the `email`
// registry resource lands in EMAIL-P1-03, when these can be typed
// against ActivityLogAction like the campaign events are.
export const EMAIL_AUDIT_EVENTS = {
  SEND_ACCEPTED: "email.send_accepted",
  SEND_CANCELLED: "email.send_cancelled",
  SUPPRESSION_CREATED: "email.suppression_created",
  SUPPRESSION_REMOVED: "email.suppression_removed",
  CONSENT_RECORDED: "email.consent_recorded",
  CONSENT_WITHDRAWN: "email.consent_withdrawn",
  SETTINGS_UPDATED: "email.settings_updated",
} as const

// Soft bounces for the same address across sends that escalate to a
// per-organization suppression (SPEC EMAIL-R4; tunable constant).
export const EMAIL_SOFT_BOUNCE_SUPPRESSION_THRESHOLD = 3

// Limits that back database check constraints (SPEC §5, §6.4). The SPEC
// requires caps without naming numbers; these are the implementation
// values the P1-02 CHECKs will mirror.
export const EMAIL_ADDRESS_MAX_LENGTH = 254 // ck_email_address_len
export const EMAIL_SUBJECT_MIN_LENGTH = 1
export const EMAIL_SUBJECT_MAX_LENGTH = 200 // ck_email_send_subject_len
export const EMAIL_BODY_TEXT_MIN_LENGTH = 1
export const EMAIL_BODY_TEXT_MAX_LENGTH = 100_000 // ck_email_send_body_text_len
export const EMAIL_BODY_HTML_MAX_LENGTH = 200_000 // ck_email_send_body_html_len
export const EMAIL_FROM_NAME_MAX_LENGTH = 100 // ck_email_org_settings_from_name_len
export const EMAIL_FOOTER_LINE_MAX_LENGTH = 500 // ck_email_org_settings_footer_line_len
export const EMAIL_CONSENT_EVIDENCE_MAX_LENGTH = 500 // ck_email_consent_evidence_len
export const EMAIL_DISPLAY_NAME_MAX_LENGTH = 200 // ck_email_send_recipient_display_name_len

// Query & pagination constants
export const EMAIL_DEFAULT_PAGE = 1
export const EMAIL_DEFAULT_PAGE_SIZE = 20
export const EMAIL_MAX_PAGE_SIZE = 100
export const EMAIL_SEARCH_MAX_LENGTH = 100
