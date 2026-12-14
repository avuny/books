import type { ActivityLogAction } from "../activity-log/index.js"

export const LEAD_STATUSES = [
  "NEW",
  "CONTACTED",
  "QUALIFIED",
  "DISQUALIFIED",
  "CONVERTED",
] as const
export type LeadStatus = (typeof LEAD_STATUSES)[number]

export const LEAD_SOURCES = [
  "WEBSITE",
  "REFERRAL",
  "WALK_IN",
  "PHONE",
  "SOCIAL",
  "EVENT",
  "OTHER",
] as const
export type LeadSource = (typeof LEAD_SOURCES)[number]

// Audit events (SPEC §3.1, §6.3; LEAD-R10). The action strings are derived
// from the registry (modules/registry.ts) once the lead resource lands.
export const LEAD_AUDIT_EVENTS = {
  CREATED: "lead.created",
  UPDATED: "lead.updated",
  QUALIFIED: "lead.qualified",
  DISQUALIFIED: "lead.disqualified",
  CONVERTED: "lead.converted",
  REOPENED: "lead.reopened",
  DELETED: "lead.deleted",
} as const satisfies Record<string, ActivityLogAction>

// Limits that back database check constraints
export const LEAD_COMPANY_NAME_MAX_LENGTH = 150 // ck_crm_lead_company_name_len
export const LEAD_CONTACT_NAME_MIN_LENGTH = 1
export const LEAD_CONTACT_NAME_MAX_LENGTH = 150 // ck_crm_lead_contact_name_len
export const LEAD_EMAIL_MAX_LENGTH = 254 // ck_crm_lead_email_len
export const LEAD_PHONE_MIN_DIGITS = 3
export const LEAD_PHONE_MAX_LENGTH = 32 // ck_crm_lead_phone_len
export const LEAD_DISQUALIFIED_REASON_MAX_LENGTH = 500 // ck_crm_lead_disqualified_reason_len

// Query & pagination constants
export const LEAD_DEFAULT_PAGE = 1
export const LEAD_DEFAULT_PAGE_SIZE = 20
export const LEAD_MAX_PAGE_SIZE = 100
export const LEAD_SEARCH_MAX_LENGTH = 100
export const LEAD_OPTION_DEFAULT_LIMIT = 20
export const LEAD_OPTION_MAX_LIMIT = 50
