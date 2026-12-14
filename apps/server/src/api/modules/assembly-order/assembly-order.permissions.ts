import type { PermissionKey } from "@avuny/contracts"

export const ASSEMBLY_ORDER_PERMISSIONS = {
  CREATE: "create:assembly-order",
  READ: "read:assembly-order",
  UPDATE: "update:assembly-order",
  DELETE: "delete:assembly-order",
  POST: "post:assembly-order",
  REVERSE: "reverse:assembly-order",
  CANCEL: "cancel:assembly-order",
} as const satisfies Record<string, PermissionKey>
