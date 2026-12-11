import type { PermissionKey } from "@avuny/contracts"

/** Permission strings checked by the operational-branch service (`<action>:<route-key resource>`). */
export const OPERATIONAL_BRANCH_PERMISSIONS = {
  CREATE: "create:operational_branch",
  READ: "read:operational_branch",
  UPDATE: "update:operational_branch",
  DELETE: "delete:operational_branch",
  DEACTIVATE: "deactivate:operational_branch",
} as const satisfies Record<string, PermissionKey>
