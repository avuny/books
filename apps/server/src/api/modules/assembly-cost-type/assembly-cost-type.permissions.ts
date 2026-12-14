import type { PermissionKey } from "@avuny/contracts"

export const ASSEMBLY_COST_TYPE_PERMISSIONS = {
  CREATE: "create:assembly-cost-type",
  READ: "read:assembly-cost-type",
  UPDATE: "update:assembly-cost-type",
  DELETE: "delete:assembly-cost-type",
} as const satisfies Record<string, PermissionKey>
