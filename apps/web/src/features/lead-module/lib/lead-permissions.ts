import { hasPermission, type PermissionSnapshot } from "@avuny/contracts"

import type { LeadAbilities } from "../types.js"

/**
 * Pure permission derivation for the lead UI. Hiding is cosmetic only; the
 * server enforces every lead permission.
 */
export function deriveLeadAbilities(
  snapshot: PermissionSnapshot,
): LeadAbilities {
  return {
    canCreate: hasPermission(snapshot, "create:lead"),
    canRead: hasPermission(snapshot, "read:lead"),
    canUpdate: hasPermission(snapshot, "update:lead"),
    canDelete: hasPermission(snapshot, "delete:lead"),
    canQualify: hasPermission(snapshot, "qualify:lead"),
    canConvert: hasPermission(snapshot, "convert:lead"),
  }
}
