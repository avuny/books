import type { ActivityLogAction } from "../activity-log/index.js"

export const CAMPAIGN_STATUSES = [
  "DRAFT",
  "ACTIVE",
  "COMPLETED",
  "CANCELLED",
] as const
export type CampaignStatus = (typeof CAMPAIGN_STATUSES)[number]

export const CAMPAIGN_CHANNELS = [
  "EMAIL",
  "SOCIAL_MEDIA",
  "EVENT",
  "ADVERTISING",
  "REFERRAL",
  "OTHER",
] as const
export type CampaignChannel = (typeof CAMPAIGN_CHANNELS)[number]

// Audit events (SPEC §3.1, §6.3; CAM-R9). The action strings are derived
// from the registry (modules/registry.ts) once the campaign resource lands.
export const CAMPAIGN_AUDIT_EVENTS = {
  CREATED: "campaign.created",
  UPDATED: "campaign.updated",
  DELETED: "campaign.deleted",
  ACTIVATED: "campaign.activated",
  COMPLETED: "campaign.completed",
  CANCELLED: "campaign.cancelled",
  RECIPIENT_ADDED: "campaign.recipient_added",
  RECIPIENT_REMOVED: "campaign.recipient_removed",
} as const satisfies Record<string, ActivityLogAction>

// Limits that back database check constraints
export const CAMPAIGN_NAME_MIN_LENGTH = 1
export const CAMPAIGN_NAME_MAX_LENGTH = 200 // ck_crm_campaign_name_len
export const CAMPAIGN_MAX_MINOR_COST_DIGITS = 15
export const CAMPAIGN_CURRENCY_CODE_LENGTH = 3
export const CAMPAIGN_CURRENCY_CODE_REGEX = /^[A-Z]{3}$/

// Query & pagination constants
export const CAMPAIGN_DEFAULT_PAGE = 1
export const CAMPAIGN_DEFAULT_PAGE_SIZE = 20
export const CAMPAIGN_MAX_PAGE_SIZE = 100
export const CAMPAIGN_SEARCH_MAX_LENGTH = 100
export const CAMPAIGN_OPTION_DEFAULT_LIMIT = 20
export const CAMPAIGN_OPTION_MAX_LIMIT = 50
