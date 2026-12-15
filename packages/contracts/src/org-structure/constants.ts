import type { ActivityLogAction } from "../activity-log/index.js"

export const ORG_STRUCTURE_STATUSES = ["ACTIVE", "INACTIVE"] as const
export type OrgStructureStatus = (typeof ORG_STRUCTURE_STATUSES)[number]

// Audit events (SPEC §6, H13; security SPEC R5). The action strings are
// derived from the registry (modules/registry.ts). The grade
// `SENSITIVE_READ` event is logged once per unmasked disclosure of a
// salary band (D-SEC-1/2, #464; D-ORG-10).
export const DEPARTMENT_AUDIT_EVENTS = {
  CREATED: "hr_department.created",
  UPDATED: "hr_department.updated",
  DELETED: "hr_department.deleted",
} as const satisfies Record<string, ActivityLogAction>

export const POSITION_AUDIT_EVENTS = {
  CREATED: "hr_position.created",
  UPDATED: "hr_position.updated",
  DELETED: "hr_position.deleted",
} as const satisfies Record<string, ActivityLogAction>

export const BRANCH_AUDIT_EVENTS = {
  CREATED: "hr_branch.created",
  UPDATED: "hr_branch.updated",
  DELETED: "hr_branch.deleted",
} as const satisfies Record<string, ActivityLogAction>

export const GRADE_AUDIT_EVENTS = {
  CREATED: "hr_grade.created",
  UPDATED: "hr_grade.updated",
  DELETED: "hr_grade.deleted",
  SENSITIVE_READ: "hr_grade.sensitive_read",
} as const satisfies Record<string, ActivityLogAction>

// Limits that back database check constraints
export const ORG_STRUCTURE_CODE_MIN_LENGTH = 1
export const ORG_STRUCTURE_CODE_MAX_LENGTH = 32 // ck_hr_*_code_len
export const ORG_STRUCTURE_NAME_MIN_LENGTH = 1
export const ORG_STRUCTURE_NAME_MAX_LENGTH = 150 // ck_hr_*_name_len
export const ORG_STRUCTURE_TITLE_MIN_LENGTH = 1
export const ORG_STRUCTURE_TITLE_MAX_LENGTH = 150 // ck_hr_*_title_len
export const ORG_STRUCTURE_ADDRESS_MAX_LENGTH = 500 // ck_hr_branch_address_len
export const ORG_STRUCTURE_GRADE_RANK_MIN = 1 // ck_hr_grade_rank
export const ORG_STRUCTURE_HEADCOUNT_MIN = 0 // ck_hr_position_headcount_planned
export const ORG_STRUCTURE_BAND_MIN = 0 // ck_hr_grade_salary_band_min/max

// Query & pagination constants
export const ORG_STRUCTURE_DEFAULT_PAGE = 1
export const ORG_STRUCTURE_DEFAULT_PAGE_SIZE = 20
export const ORG_STRUCTURE_MAX_PAGE_SIZE = 100
export const ORG_STRUCTURE_SEARCH_MAX_LENGTH = 100
export const ORG_STRUCTURE_OPTION_DEFAULT_LIMIT = 20
export const ORG_STRUCTURE_OPTION_MAX_LIMIT = 50

/** Org chart depth cap (SPEC §4 R4): the tree never goes deeper than this. */
export const ORG_CHART_MAX_DEPTH = 10
