import { hasPermission, type PermissionSnapshot } from "@avuny/contracts"

import type { EmployeeAbilities } from "../types.js"

/**
 * Pure permission derivation for the employee UI. Hiding is cosmetic only;
 * the server enforces every employee permission.
 */
export function deriveEmployeeAbilities(
  snapshot: PermissionSnapshot,
): EmployeeAbilities {
  return {
    canList: hasPermission(snapshot, "list:employee"),
    canCreate: hasPermission(snapshot, "create:employee"),
    canRead: hasPermission(snapshot, "read:employee"),
    canUpdate: hasPermission(snapshot, "update:employee"),
    canDelete: hasPermission(snapshot, "delete:employee"),
    canTerminate: hasPermission(snapshot, "terminate:employee"),
    canReadSensitive: hasPermission(snapshot, "read_sensitive:employee"),
  }
}
