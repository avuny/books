import type { PermissionKey } from "@avuny/contracts"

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
 *   here only for a non-requester viewing a nationalId/birthDate
 *   proposal unmasked (D-SEC-5/G2); that disclosure is logged as
 *   `employee.sensitive_read` (#464). The requester always sees
 *   their own proposal, with no entry.
 */
export const SELF_SERVICE_PERMISSIONS = {
  READ: "read:hr-self",
  REQUEST_CHANGE: "request_change:hr-self",
  DECIDE: "decide:hr-self",
  EMPLOYEE_READ_SENSITIVE: "read_sensitive:employee",
} as const satisfies Record<string, PermissionKey>
