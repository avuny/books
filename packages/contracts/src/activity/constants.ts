import type { ActivityLogAction } from "../activity-log/index.js"

export const ACTIVITY_TYPES = [
  "CALL",
  "EMAIL",
  "MEETING",
  "NOTE",
  "TASK",
] as const
export type ActivityType = (typeof ACTIVITY_TYPES)[number]

/** Derived status (ACT-D1): no stored status column — derived from completed_at / cancelled_at. */
export const ACTIVITY_STATUSES = ["OPEN", "COMPLETED", "CANCELLED"] as const
export type ActivityStatus = (typeof ACTIVITY_STATUSES)[number]

// Audit events (SPEC §3.1, §6.3; ACT-R6). The action strings are derived
// from the registry (modules/registry.ts) via the crm_activity resource.
export const ACTIVITY_AUDIT_EVENTS = {
  CREATED: "crm_activity.created",
  UPDATED: "crm_activity.updated",
  COMPLETED: "crm_activity.completed",
  CANCELLED: "crm_activity.cancelled",
  DELETED: "crm_activity.deleted",
} as const satisfies Record<string, ActivityLogAction>

// Limits that back database check constraints
export const ACTIVITY_TITLE_MIN_LENGTH = 1
export const ACTIVITY_TITLE_MAX_LENGTH = 150 // ck_crm_activity_title_len
export const ACTIVITY_BODY_MAX_LENGTH = 2000 // ck_crm_activity_body_len
export const ACTIVITY_OUTCOME_MAX_LENGTH = 1000 // ck_crm_activity_outcome_len
export const ACTIVITY_CANCEL_REASON_MAX_LENGTH = 500 // ck_crm_activity_outcome_len
export const ACTIVITY_FOLLOW_UP_TITLE_MAX_LENGTH = 150

// Query & pagination constants
export const ACTIVITY_DEFAULT_PAGE = 1
export const ACTIVITY_DEFAULT_PAGE_SIZE = 20
export const ACTIVITY_MAX_PAGE_SIZE = 100
export const ACTIVITY_SEARCH_MAX_LENGTH = 100
export const ACTIVITY_OPTION_DEFAULT_LIMIT = 20
export const ACTIVITY_OPTION_MAX_LIMIT = 50
