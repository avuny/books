import type { PermissionKey } from "@avuny/contracts"

export const ACTIVITY_PERMISSIONS = {
  LIST: "list:crm-activity",
  CREATE: "create:crm-activity",
  READ: "read:crm-activity",
  UPDATE: "update:crm-activity",
  DELETE: "delete:crm-activity",
  COMPLETE: "complete:crm-activity",
} as const satisfies Record<string, PermissionKey>
