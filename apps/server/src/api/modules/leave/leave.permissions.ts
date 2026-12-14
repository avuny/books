import type { PermissionKey } from "@avuny/contracts"

/**
 * Leave permission keys (HR 04, #467). Resource parts are kebab-case,
 * like attendance ("list:hr-attendance"); the registry resources are
 * hr_leave_request / hr_leave_type / hr_leave_policy / hr_leave_ledger
 * (SPEC §5, NAV.md §2 items 8–9). NAV.md writes the keys with
 * underscores (`list:hr_leave_request`); the code precedent wins.
 *
 * Requests are never deleted (H8): a request ends CANCELLED, so there
 * is no DELETE key for hr-leave-request. The ledger has no create/update
 * Submit / cancel run under create OR update (#1425) so a
 * create-only self-service member can submit their own draft;
 * editing stays update-only. The ledger has no create/update
 * keys of its own: rows are written by approval (USAGE), accrual
 * (ACCRUAL) and the adjust endpoint, all under `adjust:hr-leave-ledger`.
 */
export const LEAVE_PERMISSIONS = {
  REQUEST_LIST: "list:hr-leave-request",
  REQUEST_CREATE: "create:hr-leave-request",
  REQUEST_READ: "read:hr-leave-request",
  REQUEST_UPDATE: "update:hr-leave-request",
  REQUEST_APPROVE: "approve:hr-leave-request",
  REQUEST_READ_ALL: "read_all:hr-leave-request",
  TYPE_LIST: "list:hr-leave-type",
  TYPE_CREATE: "create:hr-leave-type",
  TYPE_READ: "read:hr-leave-type",
  TYPE_UPDATE: "update:hr-leave-type",
  TYPE_DELETE: "delete:hr-leave-type",
  POLICY_LIST: "list:hr-leave-policy",
  POLICY_CREATE: "create:hr-leave-policy",
  POLICY_READ: "read:hr-leave-policy",
  POLICY_UPDATE: "update:hr-leave-policy",
  POLICY_DELETE: "delete:hr-leave-policy",
  LEDGER_LIST: "list:hr-leave-ledger",
  LEDGER_ADJUST: "adjust:hr-leave-ledger",
} as const satisfies Record<string, PermissionKey>
