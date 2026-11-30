import type { ActivityLogAction } from "../activity-log/index.js"

export const OPPORTUNITY_STAGES = [
  "PROSPECTING",
  "QUALIFICATION",
  "PROPOSAL",
  "NEGOTIATION",
  "WON",
  "LOST",
] as const
export type OpportunityStage = (typeof OPPORTUNITY_STAGES)[number]

/** The four non-terminal stages a deal moves between (SPEC §3.1). */
export const OPPORTUNITY_OPEN_STAGES = [
  "PROSPECTING",
  "QUALIFICATION",
  "PROPOSAL",
  "NEGOTIATION",
] as const
export type OpportunityOpenStage = (typeof OPPORTUNITY_OPEN_STAGES)[number]

/** Stages from which a deal may be won or lost (SPEC §3.1, DEAL-R5). */
export const OPPORTUNITY_CLOSABLE_STAGE = "NEGOTIATION" as const

// Audit events (SPEC §3.3, §6.3; DEAL-R8). The action strings are derived
// from the registry (modules/registry.ts) via the opportunity resource.
export const OPPORTUNITY_AUDIT_EVENTS = {
  CREATED: "opportunity.created",
  UPDATED: "opportunity.updated",
  ADVANCED: "opportunity.advanced",
  WON: "opportunity.won",
  LOST: "opportunity.lost",
  REOPENED: "opportunity.reopened",
  DELETED: "opportunity.deleted",
} as const satisfies Record<string, ActivityLogAction>

// Limits that back database check constraints
export const OPPORTUNITY_TITLE_MIN_LENGTH = 1
export const OPPORTUNITY_TITLE_MAX_LENGTH = 150 // ck_crm_opportunity_title_len
export const OPPORTUNITY_LOST_REASON_MAX_LENGTH = 500 // ck_crm_opportunity_lost_reason_len
export const OPPORTUNITY_CURRENCY_CODE_LENGTH = 3
/** Wire amounts are digit strings of at most 15 digits (accounting precedent). */
export const OPPORTUNITY_MAX_MINOR_AMOUNT_DIGITS = 15
/** ISO 4217 code: exactly three uppercase letters. */
export const OPPORTUNITY_CURRENCY_CODE_REGEX = /^[A-Z]{3}$/

// Query & pagination constants
export const OPPORTUNITY_DEFAULT_PAGE = 1
export const OPPORTUNITY_DEFAULT_PAGE_SIZE = 20
export const OPPORTUNITY_MAX_PAGE_SIZE = 100
export const OPPORTUNITY_SEARCH_MAX_LENGTH = 100
export const OPPORTUNITY_OPTION_DEFAULT_LIMIT = 20
export const OPPORTUNITY_OPTION_MAX_LIMIT = 50

// Reporting (SPEC §10, DEAL-P4-01): aging buckets in days, by age since
// creation and by time in the current stage.
export const PIPELINE_REPORT_AGING_BUCKETS = [
  "0-7",
  "8-30",
  "31-90",
  "90+",
] as const
export type PipelineReportAgingBucket =
  (typeof PIPELINE_REPORT_AGING_BUCKETS)[number]
