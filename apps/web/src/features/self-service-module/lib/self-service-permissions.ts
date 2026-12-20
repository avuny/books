import { hasPermission, type PermissionSnapshot } from "@avuny/contracts"

import type { SelfServiceAbilities } from "../types.js"

/**
 * Pure permission derivation for the /me UI. Hiding is cosmetic only;
 * the server enforces every permission. Keys follow
 * `docs/modules/hr/NAV.md` §2 and the #471 registry entries
 * (D-SS-1: `decide:hr-self` is the HR-only decide grant).
 *
 * The /me write actions (request leave, clock in, clock out) are
 * gated on `request_change:hr-self` alone, matching the server:
 * every /me write checks that grant first, and since #1401/#1837 it
 * also satisfies the owning service's create/update check on the
 * actor's own linked row — which is the only row /me ever writes.
 * Keying these buttons on `create:hr_leave_request` /
 * `create|update:hr_attendance` instead hid them from the shipped
 * Employee role (which holds `request_change:hr-self` and none of
 * those) and offered them to actors the /me routes refuse (#1431).
 */
export function deriveSelfServiceAbilities(
  snapshot: PermissionSnapshot,
): SelfServiceAbilities {
  const canRequestChange = hasPermission(snapshot, "request_change:hr-self")
  return {
    canReadSelf: hasPermission(snapshot, "read:hr-self"),
    canRequestChange,
    canDecideChangeRequest: hasPermission(snapshot, "decide:hr-self"),
    canCreateLeaveRequest: canRequestChange,
    canClockIn: canRequestChange,
    canClockOut: canRequestChange,
    canReadSensitive: false,
  }
}
