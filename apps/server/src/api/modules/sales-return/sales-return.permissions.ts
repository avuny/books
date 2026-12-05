import type { PermissionKey } from "@avuny/contracts"

export const SALES_RETURN_PERMISSIONS = {
  CREATE: "create:sales-return",
  READ: "read:sales-return",
  UPDATE: "update:sales-return",
  DELETE: "delete:sales-return",
  POST: "post:sales-return",
  REVERSE: "reverse:sales-return",
  /**
   * Costing's own key, not this module's. A caller without it never sees the inherited cost of a
   * return line or the header total (SPEC R38, AC17).
   */
  COST_READ: "read:inventory-costing",
} as const satisfies Record<string, PermissionKey>
