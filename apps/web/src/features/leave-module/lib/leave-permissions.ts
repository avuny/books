import { hasPermission, type PermissionSnapshot } from "@avuny/contracts"

import type { LeaveAbilities } from "../types.js"

/**
 * Pure permission derivation for the leave UI. Hiding is cosmetic only;
 * the server enforces every leave permission. Keys follow
 * `docs/modules/hr/NAV.md` §2. There is no `read_sensitive` key for
 * leave in NAV.md, so `canReadSensitive` is always false (see
 * `types.ts`).
 */
export function deriveLeaveAbilities(
  snapshot: PermissionSnapshot,
): LeaveAbilities {
  return {
    canListRequests: hasPermission(snapshot, "list:hr_leave_request"),
    canCreateRequest: hasPermission(snapshot, "create:hr_leave_request"),
    canReadRequest: hasPermission(snapshot, "read:hr_leave_request"),
    canUpdateRequest: hasPermission(snapshot, "update:hr_leave_request"),
    canApproveRequest: hasPermission(snapshot, "approve:hr_leave_request"),
    canReadAllRequests: hasPermission(snapshot, "read_all:hr_leave_request"),
    canListTypes: hasPermission(snapshot, "list:hr_leave_type"),
    canCreateType: hasPermission(snapshot, "create:hr_leave_type"),
    canReadType: hasPermission(snapshot, "read:hr_leave_type"),
    canUpdateType: hasPermission(snapshot, "update:hr_leave_type"),
    canDeleteType: hasPermission(snapshot, "delete:hr_leave_type"),
    canAdjustLedger: hasPermission(snapshot, "adjust:hr_leave_ledger"),
    canReadSensitive: false,
  }
}
