import type { PermissionKey } from "@avuny/contracts"

export const SUPPLIER_CREDIT_NOTE_PERMISSIONS = {
  CREATE: "create:supplier-credit-note",
  READ: "read:supplier-credit-note",
  UPDATE: "update:supplier-credit-note",
  DELETE: "delete:supplier-credit-note",
  POST: "post:supplier-credit-note",
  REVERSE: "reverse:supplier-credit-note",
} as const satisfies Record<string, PermissionKey>
