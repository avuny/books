import type { PermissionKey } from "@avuny/contracts"

export const OPPORTUNITY_PERMISSIONS = {
  LIST: "list:opportunity",
  CREATE: "create:opportunity",
  READ: "read:opportunity",
  UPDATE: "update:opportunity",
  DELETE: "delete:opportunity",
  WIN: "win:opportunity",
  LOSE: "lose:opportunity",
} as const satisfies Record<string, PermissionKey>
