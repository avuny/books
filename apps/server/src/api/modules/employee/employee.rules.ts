import { EmployeeErrorCode } from "@avuny/contracts/employee"
import type { EmployeeStatus } from "@avuny/contracts/employee"

/**
 * Allowed status transitions for the generic `update` endpoint (D-EMP-6,
 * SPEC §4 R6). There is no `activate` action: activation/suspension go
 * through `update` with a `status` field.
 *
 * - DRAFT can only become ACTIVE.
 * - ACTIVE and SUSPENDED toggle between each other.
 * - TERMINATED is terminal: nothing leaves it, and `update` can never
 *   target it — termination goes through the terminate endpoint only.
 * - ON_LEAVE is never a target of `update` (D-EMP-7: the leave module
 *   owns it, #467) and never a source either: returning from leave is
 *   owned by the leave module, not by an employee `update`.
 * - DRAFT is never a target (an employee never goes back to DRAFT).
 */
const ALLOWED_TRANSITIONS: Readonly<
  Record<EmployeeStatus, readonly EmployeeStatus[]>
> = {
  DRAFT: ["ACTIVE"],
  ACTIVE: ["SUSPENDED"],
  SUSPENDED: ["ACTIVE"],
  ON_LEAVE: [],
  TERMINATED: [],
}

export function canTransition(from: EmployeeStatus, to: EmployeeStatus): boolean {
  return ALLOWED_TRANSITIONS[from].includes(to)
}

/**
 * D-EMP-6 — the terminate endpoint's allowed sources. Termination is a
 * lifecycle action, not a status update, so it has its own table:
 * only an ACTIVE or SUSPENDED employee can be terminated. A DRAFT
 * employee is not terminated (delete it instead); an ON_LEAVE employee
 * returns from leave first (leave module, #467). TERMINATED is handled
 * separately with HR_EMPLOYEE_ALREADY_TERMINATED.
 */
export function canTerminateFrom(from: EmployeeStatus): boolean {
  return from === "ACTIVE" || from === "SUSPENDED"
}

/**
 * D-EMP-4 — terminating REQUIRES a non-empty reason. The route schema
 * already rejects a missing/blank reason with 422; this is the
 * service-level check for direct callers.
 */
export function hasTerminateReason(reason: string | undefined | null): boolean {
  return typeof reason === "string" && reason.trim().length > 0
}

/**
 * SPEC §5 — delete is soft, and only for a DRAFT employee with no job
 * history. Any tracked change (R6) writes a job-history row, so a
 * non-zero history count blocks deletion even while the employee is
 * still DRAFT.
 */
export function isDraftDeletable(
  status: EmployeeStatus,
  jobHistoryCount: number
): boolean {
  return status === "DRAFT" && jobHistoryCount === 0
}

/**
 * Maps the Party port's assertActiveVendor reasons to Employee error
 * codes. A missing Party (or a Party without the VENDOR role) is
 * HR_EMPLOYEE_PARTY_NOT_FOUND (404); an inactive role is
 * HR_EMPLOYEE_PARTY_ROLE_NOT_ACTIVE (422, mirroring lead's
 * CRM_PARTY_ROLE_NOT_ACTIVE).
 */
export function mapPartyNotActiveReason(
  reason: "party_not_found" | "party_not_vendor" | "party_inactive"
): EmployeeErrorCode {
  if (reason === "party_inactive")
    return EmployeeErrorCode.HR_EMPLOYEE_PARTY_ROLE_NOT_ACTIVE
  return EmployeeErrorCode.HR_EMPLOYEE_PARTY_NOT_FOUND
}

// ── exported rules object (Party pattern) ──────────────────────────────────

export const employeeRules = {
  canTransition,
  canTerminateFrom,
  hasTerminateReason,
  isDraftDeletable,
  mapPartyNotActiveReason,
}

export type EmployeeRules = typeof employeeRules
