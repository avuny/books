import type { ActivityLogAction } from "../activity-log/index.js"

/**
 * Leave request lifecycle (leave SPEC §3, §4 R3–R4). A request starts
 * DRAFT, is submitted to PENDING, and is decided once (APPROVED or
 * REJECTED). A DRAFT or PENDING request can be CANCELLED; a decided
 * request cannot change state again (HR_LEAVE_REQUEST_INVALID_STATE /
 * HR_LEAVE_REQUEST_ALREADY_DECIDED, 409).
 */
export const LEAVE_REQUEST_STATUSES = [
  "DRAFT",
  "PENDING",
  "APPROVED",
  "REJECTED",
  "CANCELLED",
] as const
export type LeaveRequestStatus = (typeof LEAVE_REQUEST_STATUSES)[number]

/** The decision an approver records on a leave request (SPEC §4 R4). */
export const LEAVE_REQUEST_DECISIONS = ["APPROVED", "REJECTED"] as const
export type LeaveRequestDecision = (typeof LEAVE_REQUEST_DECISIONS)[number]

/**
 * Append-only ledger entry types (leave SPEC §3). Balance is the sum of
 * the rows, never a stored editable number (R1). USAGE and EXPIRY rows
 * carry a negative quantity; ACCRUAL, ADJUSTMENT and CARRY_OVER carry
 * the sign of their quantity.
 */
export const LEAVE_LEDGER_ENTRY_TYPES = [
  "ACCRUAL",
  "USAGE",
  "ADJUSTMENT",
  "EXPIRY",
  "CARRY_OVER",
] as const
export type LeaveLedgerEntryType = (typeof LEAVE_LEDGER_ENTRY_TYPES)[number]

/**
 * Shared lifecycle for leave types (leave SPEC §3, D-HR-8). A new type
 * starts DRAFT: statutory leave types are DRAFT-only data until an
 * accountant verifies the figures and Khaled approves them, and the DB
 * defaults the status column to DRAFT. ACTIVE is the usable state;
 * INACTIVE is how a referenced type is retired instead of deleted.
 */
export const LEAVE_TYPE_STATUSES = ["DRAFT", "ACTIVE", "INACTIVE"] as const
export type LeaveTypeStatus = (typeof LEAVE_TYPE_STATUSES)[number]

/**
 * How unused entitlement carries over (leave SPEC §3: "carry_over
 * rule"). The rule lives in the leave-type row as data, never as a
 * constant — this enum only names the modes. CARRY_UP_TO_DAYS caps the
 * carried amount at `carryOverMaxHalfUnits` on the type.
 */
export const LEAVE_CARRY_OVER_MODES = [
  "NONE",
  "CARRY_ALL",
  "CARRY_UP_TO_DAYS",
] as const
export type LeaveCarryOverMode = (typeof LEAVE_CARRY_OVER_MODES)[number]

/**
 * Gender restriction on a leave type (leave SPEC §3: "gender or tenure
 * restriction as data"). Null means the type applies to every gender;
 * the value is data on the row, never a rule in code.
 */
export const LEAVE_GENDERS = ["MALE", "FEMALE"] as const
export type LeaveGender = (typeof LEAVE_GENDERS)[number]

// Audit events (leave SPEC §6, H13). The action strings are derived
// from the registry (modules/registry.ts), so only registry events may
// appear here — `as const satisfies Record<string, ActivityLogAction>`
// would fail typecheck otherwise. Approving a request logs
// `hr_leave_request.approved` (REGISTRY.md §4 event note); `read_all`
// has no event, like `read` (D-HR-21 log not built, D-EMP-3). The
// ledger adjustment logs `hr_leave_ledger.adjusted` (REGISTRY.md §4
// line 91 lists CRUD events plus `approved` for hr_leave_request; no
// event is specified for the ledger adjust action, so "adjusted" is
// the builder's pick following the past-tense event convention).
// A request that is submitted logs `hr_leave_request.updated` (the
// status change is an update); a cancellation logs
// `hr_leave_request.updated` as well — there is no separate `cancelled`
// event in the registry. A REJECTED decision also logs
// `hr_leave_request.updated` (D-LVE-8): the registry has no `reject`
// action and no `hr_leave_request.rejected` event, so the update
// action's event is the valid one; APPROVED logs
// `hr_leave_request.approved`.
export const LEAVE_REQUEST_AUDIT_EVENTS = {
  CREATED: "hr_leave_request.created",
  UPDATED: "hr_leave_request.updated",
  APPROVED: "hr_leave_request.approved",
} as const satisfies Record<string, ActivityLogAction>

export const LEAVE_TYPE_AUDIT_EVENTS = {
  CREATED: "hr_leave_type.created",
  UPDATED: "hr_leave_type.updated",
  DELETED: "hr_leave_type.deleted",
} as const satisfies Record<string, ActivityLogAction>

export const LEAVE_POLICY_AUDIT_EVENTS = {
  CREATED: "hr_leave_policy.created",
  UPDATED: "hr_leave_policy.updated",
  DELETED: "hr_leave_policy.deleted",
} as const satisfies Record<string, ActivityLogAction>

export const LEAVE_LEDGER_AUDIT_EVENTS = {
  ADJUSTED: "hr_leave_ledger.adjusted",
} as const satisfies Record<string, ActivityLogAction>

// Limits that back database check constraints
export const LEAVE_TYPE_CODE_MIN_LENGTH = 1
export const LEAVE_TYPE_CODE_MAX_LENGTH = 32 // ck_hr_leave_type_code_len
export const LEAVE_NAME_MIN_LENGTH = 1
export const LEAVE_NAME_MAX_LENGTH = 150 // ck_hr_leave_type_name_len
export const LEAVE_REASON_MIN_LENGTH = 1
export const LEAVE_REASON_MAX_LENGTH = 500 // ck_hr_leave_request_reason_len
export const LEAVE_DECISION_NOTE_MAX_LENGTH = 500 // ck_hr_leave_request_decision_note_len
export const LEAVE_ADJUSTMENT_REASON_MIN_LENGTH = 1
export const LEAVE_ADJUSTMENT_REASON_MAX_LENGTH = 500 // ck_hr_leave_ledger_reason_len
/** Contract type is a free string, employee precedent (EMPLOYEE_CONTRACT_TYPE_MAX_LENGTH). */
export const LEAVE_CONTRACT_TYPE_MAX_LENGTH = 32
/** Accrual rule reference is a free string naming the rule row. */
export const LEAVE_ACCRUAL_RULE_REF_MAX_LENGTH = 128
/** Idempotency key for the accrual job (SPEC §4 R6). */
export const LEAVE_IDEMPOTENCY_KEY_MAX_LENGTH = 128
/** Ledger period is a free YYYY-MM string (7 chars); the cap is generous. */
export const LEAVE_LEDGER_PERIOD_MAX_LENGTH = 16
/** A day is two half-day units; every day quantity in this module is an integer count of half-day units (1 = half a day, 2 = one day). No floats anywhere. */
export const LEAVE_HALF_UNITS_PER_DAY = 2
export const LEAVE_DAYS_MIN = 0
/** Largest single entitlement / adjustment in half-day units (365 days). */
export const LEAVE_HALF_UNITS_MAX = 730

// Query & pagination constants
export const LEAVE_DEFAULT_PAGE = 1
export const LEAVE_DEFAULT_PAGE_SIZE = 20
export const LEAVE_MAX_PAGE_SIZE = 100
export const LEAVE_SEARCH_MAX_LENGTH = 100
export const LEAVE_OPTION_DEFAULT_LIMIT = 20
export const LEAVE_OPTION_MAX_LIMIT = 50
