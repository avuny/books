import type { PermissionKey } from "@avuny/contracts"

export const CAMPAIGN_PERMISSIONS = {
  LIST: "list:campaign",
  CREATE: "create:campaign",
  READ: "read:campaign",
  UPDATE: "update:campaign",
  DELETE: "delete:campaign",
} as const satisfies Record<string, PermissionKey>
