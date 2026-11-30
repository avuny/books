import { hasPermission, type PermissionSnapshot } from "@avuny/contracts"

import type { OpportunityAbilities } from "../types.js"

/**
 * Pure permission derivation for the deal UI. Hiding is cosmetic only; the
 * server enforces every opportunity permission. There is no delete route in
 * v1, so no canDelete: the delete permission is not offered in the UI.
 */
export function deriveOpportunityAbilities(
  snapshot: PermissionSnapshot
): OpportunityAbilities {
  return {
    canCreate: hasPermission(snapshot, "create:opportunity"),
    canRead: hasPermission(snapshot, "read:opportunity"),
    canUpdate: hasPermission(snapshot, "update:opportunity"),
    canWin: hasPermission(snapshot, "win:opportunity"),
    canLose: hasPermission(snapshot, "lose:opportunity"),
  }
}
