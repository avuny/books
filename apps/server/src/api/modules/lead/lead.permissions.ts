import type { PermissionKey } from "@avuny/contracts"

export const LEAD_PERMISSIONS = {
  LIST: "list:lead",
  CREATE: "create:lead",
  READ: "read:lead",
  UPDATE: "update:lead",
  DELETE: "delete:lead",
  QUALIFY: "qualify:lead",
  CONVERT: "convert:lead",
} as const satisfies Record<string, PermissionKey>
