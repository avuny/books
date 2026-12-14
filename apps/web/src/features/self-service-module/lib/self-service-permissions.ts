import { hasPermission, type PermissionSnapshot } from "@avuny/contracts"

import type { SelfServiceAbilities } from "../types.js"

/**
 * Pure permission derivation for the /me UI. Hiding is cosmetic only;
 * the server enforces every permission. Keys follow
 * `docs/modules/hr/NAV.md` §2 and the #471 registry entries
 * (D-SS-1: `decide:hr-self` is the HR-only decide grant).
 */
export function deriveSelfServiceAbilities(
  snapshot: PermissionSnapshot,
): SelfServiceAbilities {
  return {
    canReadSelf: hasPermission(snapshot, "read:hr-self"),
    canRequestChange: hasPermission(snapshot, "request_change:hr-self"),
    canDecideChangeRequest: hasPermission(snapshot, "decide:hr-self"),
    canCreateLeaveRequest: hasPermission(
      snapshot,
      "create:hr_leave_request",
    ),
    canClockIn: hasPermission(snapshot, "create:hr_attendance"),
    canClockOut: hasPermission(snapshot, "update:hr_attendance"),
    canReadSensitive: false,
  }
}
