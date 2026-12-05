import type { PermissionKey } from "@avuny/contracts"

export const SALES_RETURN_PERMISSIONS = {
  CREATE: "create:sales-return",
  READ: "read:sales-return",
  UPDATE: "update:sales-return",
  DELETE: "delete:sales-return",
  POST: "post:sales-return",
  REVERSE: "reverse:sales-return",
} as const satisfies Record<string, PermissionKey>
