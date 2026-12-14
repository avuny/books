import type { PermissionKey } from "@avuny/contracts"

export const PURCHASE_RETURN_PERMISSIONS = {
  CREATE: "create:purchase-return",
  READ: "read:purchase-return",
  UPDATE: "update:purchase-return",
  DELETE: "delete:purchase-return",
  POST: "post:purchase-return",
  REVERSE: "reverse:purchase-return",
} as const satisfies Record<string, PermissionKey>
