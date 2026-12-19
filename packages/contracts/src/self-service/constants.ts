import type { ActivityLogAction } from "../activity-log/index.js"
import type { PermissionKey } from "../role/permission-catalog.js"

/**
 * Profile-change-request lifecycle (self-service SPEC §3, §4 AC4).
 * A filed request starts PENDING — it is already awaiting an HR
 * decision; there is no draft / edit / submit flow in v1, so nothing
 * creates a DRAFT through the /me routes. DRAFT stays in the
 * lifecycle (and in the migration CHECK) for a future save-as-draft
 * flow and for the canDisable draft blocker (FEATURES-SPEC §6 D4:
 * unresolved drafts block disabling). A PENDING request is decided
 * once (APPROVED or REJECTED); a decided request cannot change state
 * again (HR_SELF_PROFILE_CHANGE_REQUEST_INVALID_STATE /
 * HR_SELF_PROFILE_CHANGE_REQUEST_ALREADY_DECIDED, 409). Requests are
 * never deleted: they are history (H8), and a PENDING request is
 * closed by deciding it. The decider is never the requester (H12).
 */
export const SELF_SERVICE_PROFILE_CHANGE_STATUSES = [
  "DRAFT",
  "PENDING",
  "APPROVED",
  "REJECTED",
] as const
export type ProfileChangeRequestStatus =
  (typeof SELF_SERVICE_PROFILE_CHANGE_STATUSES)[number]

/** The decision an HR approver records on a profile-change request (SPEC §4 AC4, H12). */
export const SELF_SERVICE_PROFILE_CHANGE_DECISIONS = [
  "APPROVED",
  "REJECTED",
] as const
export type ProfileChangeRequestDecision =
  (typeof SELF_SERVICE_PROFILE_CHANGE_DECISIONS)[number]

/**
 * Fields an employee may request a change to, but never edit directly
 * (self-service SPEC §3: "for fields employees may request but not
 * edit"). Names match the employee DTO field names so a decided
 * APPROVED request maps onto the employee row directly. Pay and
 * position are never here (SPEC §1: changing own pay or position is
 * out of scope). `nationalId` / `birthDate` are sensitive (H7): a
 * proposed value for them is masked for a non-requester without
 * `read_sensitive:employee` (the requester sees their own), and
 * never appears in activity-log metadata or logs. The field list has
 * no source that enumerates it — it is a recommended answer for
 * Bot-001 / Khaled (open question D-SS-6 in the module PROGRESS).
 */
export const SELF_SERVICE_PROFILE_CHANGE_FIELDS = [
  "firstNameEn",
  "lastNameEn",
  "firstNameAr",
  "lastNameAr",
  "nationalId",
  "birthDate",
] as const
export type ProfileChangeField =
  (typeof SELF_SERVICE_PROFILE_CHANGE_FIELDS)[number]

/**
 * /me home sections (self-service SPEC §4 R2). Each section appears
 * only when its owning module is effective (entitled AND enabled AND
 * dependencies effective); a section whose owner is off shows
 * nothing, not an error. `profile` is the module's own section and
 * shows when `hr_self_service` is effective. Payslips and documents
 * are not sections in v1: payroll (#469) is not merged and the
 * attachments module does not exist, so those cards stay hidden
 * (D-SS-5) rather than appearing as empty sections.
 */
export const SELF_SERVICE_ME_SECTIONS = [
  "leave",
  "attendance",
  "expenses",
  "profile",
] as const
export type MeSectionKey = (typeof SELF_SERVICE_ME_SECTIONS)[number]

// Audit events (self-service SPEC §6, H13). The action strings are
// derived from the registry (modules/registry.ts), so only registry
// events may appear here — `as const satisfies Record<string,
// ActivityLogAction>` would fail typecheck otherwise. `read` has no
// event (read-only actions are never logged, REGISTRY.md §4). Filing
// a request logs `hr_self.change_requested`; deciding one logs
// `hr_self.change_decided` (D-SS-1). No sensitive values in metadata:
// the proposed value is never logged (H7).
export const SELF_SERVICE_AUDIT_EVENTS = {
  REQUEST_CHANGE: "hr_self.change_requested",
  DECIDE: "hr_self.change_decided",
} as const satisfies Record<string, ActivityLogAction>

// Limits that back database check constraints
export const SELF_SERVICE_PROPOSED_VALUE_MIN_LENGTH = 1
export const SELF_SERVICE_PROPOSED_VALUE_MAX_LENGTH = 500 // ck_hr_profile_change_request_proposed_value_len
export const SELF_SERVICE_DECISION_NOTE_MAX_LENGTH = 500 // ck_hr_profile_change_request_decision_note_len

// Query & pagination constants
export const SELF_SERVICE_DEFAULT_PAGE = 1
export const SELF_SERVICE_DEFAULT_PAGE_SIZE = 20
export const SELF_SERVICE_MAX_PAGE_SIZE = 100
export const SELF_SERVICE_SEARCH_MAX_LENGTH = 100

/**
 * Self-service permission keys (HR 12, #471). Resource parts are
 * kebab-case, like leave ("list:hr-leave-request") and expenses
 * ("list:hr-expense-claim"); the registry resource is `hr_self`
 * (SPEC §5, NAV.md §2 row 1). NAV.md writes the keys with underscores
 * (`read:hr_self`); the code precedent wins.
 *
 * - READ covers every /me read: home, leave/attendance/expenses
 *   sections, own profile, and the own profile-change-request list/get.
 *   Reads have no activity-log event.
 * - REQUEST_CHANGE covers every /me write except deciding: profile-change
 *   requests, leave-request creation, and clock in/out. It is the only
 *   /me write grant besides DECIDE — there is no per-section write key
 *   in v1, so the owning service's own permission is the second check
 *   on delegated writes (D-SS-3).
 * - DECIDE covers deciding a profile-change request. It is NOT
 *   own-scope: the decider is an HR approver, never the requester
 *   (H12, D-SS-1).
 * There is no `read_all:hr-self` bypass and no direct-reports path:
 * /me is always own-scope (BUILD-BRIEF D-SS-3).
 * - EMPLOYEE_READ_SENSITIVE is the employee module's grant, checked
 *   by self-service only for a non-requester viewing a
 *   nationalId/birthDate proposal unmasked (D-SEC-5/G2); that
 *   disclosure is logged as `employee.sensitive_read` (#464). The
 *   requester always sees their own proposal, with no entry.
 *
 * Defined in contracts (#1401) so the owning leave/attendance/expenses
 * services can check REQUEST_CHANGE on the actor's own row without a
 * server cross-module import edge into self-service.
 */
export const SELF_SERVICE_PERMISSIONS = {
  READ: "read:hr-self",
  REQUEST_CHANGE: "request_change:hr-self",
  DECIDE: "decide:hr-self",
  EMPLOYEE_READ_SENSITIVE: "read_sensitive:employee",
} as const satisfies Record<string, PermissionKey>
