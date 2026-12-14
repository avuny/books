import { hasPermission, type PermissionSnapshot } from "@avuny/contracts"

import type { ActivityAbilities } from "../types.js"

/**
 * Pure permission derivation for the activity UI. Hiding is cosmetic only; the
 * server enforces every activity permission. `cancel` has no grantable
 * permission (event-only); its dialog checks `complete:crm-activity`.
 */
export function deriveActivityAbilities(
  snapshot: PermissionSnapshot,
): ActivityAbilities {
  return {
    canCreate: hasPermission(snapshot, "create:crm-activity"),
    canRead: hasPermission(snapshot, "read:crm-activity"),
    canUpdate: hasPermission(snapshot, "update:crm-activity"),
    canDelete: hasPermission(snapshot, "delete:crm-activity"),
    canComplete: hasPermission(snapshot, "complete:crm-activity"),
  }
}
