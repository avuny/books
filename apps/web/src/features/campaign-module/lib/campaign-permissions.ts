import { hasPermission, type PermissionSnapshot } from "@avuny/contracts"

import type { CampaignAbilities } from "../types.js"

/**
 * Pure permission derivation for the campaign UI. Hiding is cosmetic only;
 * the server enforces every campaign permission. Recipient add/remove is
 * `update:campaign` (SPEC §8), so it shares `canUpdate`.
 */
export function deriveCampaignAbilities(
  snapshot: PermissionSnapshot
): CampaignAbilities {
  return {
    canCreate: hasPermission(snapshot, "create:campaign"),
    canRead: hasPermission(snapshot, "read:campaign"),
    canUpdate: hasPermission(snapshot, "update:campaign"),
    canDelete: hasPermission(snapshot, "delete:campaign"),
  }
}
