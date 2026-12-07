import type { PermissionKey } from "@avuny/contracts"

export const PAYMENT_METHOD_PERMISSIONS = {
  CREATE: "create:payment-method",
  READ: "read:payment-method",
  UPDATE: "update:payment-method",
} as const satisfies Record<string, PermissionKey>
