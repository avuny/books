import type { ActivityLogAction } from "../activity-log/index.js"

export const CHECKLIST_TEMPLATE_TYPES = ["ONBOARDING", "OFFBOARDING"] as const
export type ChecklistTemplateType =
  (typeof CHECKLIST_TEMPLATE_TYPES)[number]

/** Who owns a checklist item: the role that must complete it (D-ONB-10). */
export const CHECKLIST_ITEM_OWNER_ROLES = [
  "EMPLOYEE",
  "MANAGER",
  "HR",
  "IT",
  "OTHER",
] as const
export type ChecklistItemOwnerRole =
  (typeof CHECKLIST_ITEM_OWNER_ROLES)[number]

export const CHECKLIST_INSTANCE_STATUSES = [
  "NOT_STARTED",
  "IN_PROGRESS",
  "COMPLETED",
  "CANCELLED",
] as const
export type ChecklistInstanceStatus =
  (typeof CHECKLIST_INSTANCE_STATUSES)[number]

export const CHECKLIST_INSTANCE_ITEM_STATUSES = [
  "PENDING",
  "COMPLETED",
  "SKIPPED",
] as const
export type ChecklistInstanceItemStatus =
  (typeof CHECKLIST_INSTANCE_ITEM_STATUSES)[number]

export const FINAL_SETTLEMENT_STATUSES = [
  "DRAFT",
  "REVIEWED",
  "APPROVED",
  "POSTED",
] as const
export type FinalSettlementStatus =
  (typeof FINAL_SETTLEMENT_STATUSES)[number]

/**
 * Settlement line kinds (D-ONB-1). Earnings are positive amounts;
 * recoveries and deductions are negative (they reduce the net).
 */
export const FINAL_SETTLEMENT_LINE_KINDS = [
  "LEAVE_PAYOUT",
  "SALARY_TO_DATE",
  "LOAN_RECOVERY",
  "ADVANCE_RECOVERY",
  "OTHER_EARNING",
  "OTHER_DEDUCTION",
] as const
export type FinalSettlementLineKind =
  (typeof FINAL_SETTLEMENT_LINE_KINDS)[number]

export const FINAL_SETTLEMENT_LINE_SOURCE_TYPES = [
  "LEAVE_TYPE",
  "LOAN",
  "ADVANCE",
  "MANUAL",
] as const
export type FinalSettlementLineSourceType =
  (typeof FINAL_SETTLEMENT_LINE_SOURCE_TYPES)[number]

export const ASSET_HANDOVER_STATUSES = ["PENDING", "HANDED_OVER"] as const
export type AssetHandoverStatus =
  (typeof ASSET_HANDOVER_STATUSES)[number]

/** Instance statuses that count as "open" for canDisable (D-ONB-15). */
export const CHECKLIST_INSTANCE_OPEN_STATUSES = [
  "NOT_STARTED",
  "IN_PROGRESS",
] as const

/** Settlement statuses that count as "pending approval" for canDisable. */
export const FINAL_SETTLEMENT_PENDING_STATUSES = [
  "DRAFT",
  "REVIEWED",
] as const

// Audit events (SPEC §8, H13). The action strings are derived from the
// registry (modules/registry.ts). `FINAL_SETTLEMENT_SENSITIVE_READ` is
// logged once per unmasked disclosure of settlement amounts
// (D-SEC-1/2, #464).
export const ONBOARDING_AUDIT_EVENTS = {
  CHECKLIST_TEMPLATE_CREATED: "hr_checklist_template.created",
  CHECKLIST_TEMPLATE_UPDATED: "hr_checklist_template.updated",
  CHECKLIST_TEMPLATE_DELETED: "hr_checklist_template.deleted",
  CHECKLIST_INSTANCE_CREATED: "hr_checklist_instance.created",
  CHECKLIST_INSTANCE_UPDATED: "hr_checklist_instance.updated",
  CHECKLIST_INSTANCE_DELETED: "hr_checklist_instance.deleted",
  CHECKLIST_INSTANCE_CANCELLED: "hr_checklist_instance.cancelled",
  CHECKLIST_INSTANCE_COMPLETED: "hr_checklist_instance.completed",
  CHECKLIST_INSTANCE_ITEM_COMPLETED:
    "hr_checklist_instance.item_completed",
  CHECKLIST_INSTANCE_ITEM_SKIPPED: "hr_checklist_instance.item_skipped",
  CHECKLIST_INSTANCE_ITEM_REOPENED: "hr_checklist_instance.item_reopened",
  ASSET_HANDOVER_CREATED: "hr_checklist_instance.handover_created",
  ASSET_HANDOVER_COMPLETED: "hr_checklist_instance.handover_completed",
  FINAL_SETTLEMENT_CREATED: "hr_final_settlement.created",
  FINAL_SETTLEMENT_UPDATED: "hr_final_settlement.updated",
  FINAL_SETTLEMENT_DELETED: "hr_final_settlement.deleted",
  FINAL_SETTLEMENT_REVIEWED: "hr_final_settlement.reviewed",
  FINAL_SETTLEMENT_APPROVED: "hr_final_settlement.approved",
  FINAL_SETTLEMENT_POSTED: "hr_final_settlement.posted",
  FINAL_SETTLEMENT_SENSITIVE_READ: "hr_final_settlement.sensitive_read",
} as const satisfies Record<string, ActivityLogAction>

// Limits that back database check constraints
export const CHECKLIST_TEMPLATE_NAME_MIN_LENGTH = 1
export const CHECKLIST_TEMPLATE_NAME_MAX_LENGTH = 150 // ck_hr_checklist_template_name_en_len / _ar_len
export const CHECKLIST_TEMPLATE_DESCRIPTION_MAX_LENGTH = 2000 // ck_hr_checklist_template_description_en_len / _ar_len
export const CHECKLIST_ITEM_TITLE_MIN_LENGTH = 1
export const CHECKLIST_ITEM_TITLE_MAX_LENGTH = 200 // ck_hr_checklist_template_item_title_en_len / _ar_len
export const CHECKLIST_ITEM_NOTE_MAX_LENGTH = 2000 // ck_hr_checklist_instance_item_note_len
export const CHECKLIST_INSTANCE_NOTES_MAX_LENGTH = 2000 // ck_hr_checklist_instance_notes_len
export const FINAL_SETTLEMENT_LABEL_MIN_LENGTH = 1
export const FINAL_SETTLEMENT_LABEL_MAX_LENGTH = 200 // ck_hr_final_settlement_line_label_len
export const FINAL_SETTLEMENT_NOTE_MAX_LENGTH = 2000 // ck_hr_final_settlement_line_note_len / approval note
export const FINAL_SETTLEMENT_APPROVAL_NOTE_MAX_LENGTH = 2000 // ck_hr_final_settlement_approval_note_len
export const ASSET_HANDOVER_NOTE_MAX_LENGTH = 2000 // ck_hr_asset_handover_note_len

// Query & pagination constants
export const ONBOARDING_DEFAULT_PAGE = 1
export const ONBOARDING_DEFAULT_PAGE_SIZE = 20
export const ONBOARDING_MAX_PAGE_SIZE = 100
export const ONBOARDING_SEARCH_MAX_LENGTH = 100
export const ONBOARDING_OPTION_DEFAULT_LIMIT = 20
export const ONBOARDING_OPTION_MAX_LIMIT = 50
