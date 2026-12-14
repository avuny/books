import type { PermissionKey } from "@avuny/contracts"

export const BILL_OF_MATERIALS_PERMISSIONS = {
  CREATE: "create:bill-of-materials",
  READ: "read:bill-of-materials",
  UPDATE: "update:bill-of-materials",
  DELETE: "delete:bill-of-materials",
} as const satisfies Record<string, PermissionKey>
