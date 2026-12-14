import type { PermissionKey } from "@avuny/contracts"

export const SYNC_PERMISSIONS = {
  PUSH: "push:sync",
  PULL: "pull:sync",
  READ: "read:sync",
} as const satisfies Record<string, PermissionKey>
