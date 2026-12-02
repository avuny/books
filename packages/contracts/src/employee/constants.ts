import type { ActivityLogAction } from "../activity-log/index.js"

export const EMPLOYEE_STATUSES = [
  "DRAFT",
  "ACTIVE",
  "ON_LEAVE",
  "SUSPENDED",
  "TERMINATED",
] as const
export type EmployeeStatus = (typeof EMPLOYEE_STATUSES)[number]

/**
 * Statuses the employee service accepts on `update` (D-EMP-6).
 * Activation / suspension go through `update.status`; TERMINATED is set
 * only by the terminate endpoint, ON_LEAVE only by the leave module
 * (D-EMP-7), and DRAFT is never re-entered.
 */
export const EMPLOYEE_UPDATABLE_STATUSES = ["ACTIVE", "SUSPENDED"] as const
export type EmployeeUpdatableStatus =
  (typeof EMPLOYEE_UPDATABLE_STATUSES)[number]

// Audit events (SPEC §6, H13; security SPEC R5). The action strings are
// derived from the registry (modules/registry.ts) once the employee
// resource lands. `read_sensitive` has no event: the D-HR-21 sensitive
// access log is not built (D-EMP-3).
export const EMPLOYEE_AUDIT_EVENTS = {
  CREATED: "employee.created",
  UPDATED: "employee.updated",
  DELETED: "employee.deleted",
  TERMINATED: "employee.terminated",
} as const satisfies Record<string, ActivityLogAction>

// Limits that back database check constraints
export const EMPLOYEE_NAME_MIN_LENGTH = 1
export const EMPLOYEE_NAME_MAX_LENGTH = 150 // ck_hr_employee_name_len
export const EMPLOYEE_FIRST_NAME_MAX_LENGTH = 150 // ck_hr_employee_first_name_len (DB: hr_employees)
export const EMPLOYEE_LAST_NAME_MAX_LENGTH = 150 // ck_hr_employee_last_name_len (DB: hr_employees)
export const EMPLOYEE_FIRST_NAME_MIN_LENGTH = 1
export const EMPLOYEE_LAST_NAME_MIN_LENGTH = 1
export const EMPLOYEE_FIRST_NAME_AR_MAX_LENGTH = 150
export const EMPLOYEE_LAST_NAME_AR_MAX_LENGTH = 150
export const EMPLOYEE_EMAIL_MAX_LENGTH = 254 // same as IDENTIFIER_MAX_LENGTH (common)
export const EMPLOYEE_PHONE_MAX_LENGTH = 32
export const EMPLOYEE_PHONE_MIN_DIGITS = 7
export const EMPLOYEE_CONTRACT_TYPE_MAX_LENGTH = 32 // ck_hr_employee_contract_type_len (DB: hr_employee_contracts)
export const EMPLOYEE_NATIONAL_ID_MIN_LENGTH = 1
export const EMPLOYEE_NATIONAL_ID_MAX_LENGTH = 50 // ck_hr_employee_national_id_len
export const EMPLOYEE_CODE_MIN_LENGTH = 1
export const EMPLOYEE_CODE_MAX_LENGTH = 32 // ck_hr_employee_code_len
export const EMPLOYEE_TERMINATE_REASON_MAX_LENGTH = 500 // ck_hr_employee_terminate_reason_len

// Query & pagination constants
export const EMPLOYEE_DEFAULT_PAGE = 1
export const EMPLOYEE_DEFAULT_PAGE_SIZE = 20
export const EMPLOYEE_MAX_PAGE_SIZE = 100
export const EMPLOYEE_SEARCH_MAX_LENGTH = 100
export const EMPLOYEE_OPTION_DEFAULT_LIMIT = 20
export const EMPLOYEE_OPTION_MAX_LIMIT = 50
