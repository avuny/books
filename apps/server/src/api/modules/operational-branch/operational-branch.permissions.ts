import type { PermissionKey } from "@avuny/contracts"

/**
 * Permission strings checked by the operational-branch service (`<action>:<route-key resource>`).
 * The registry hyphenates the resource key, so the strings read `operational-branch`, not
 * `operational_branch` (see modules/derive.ts `hyphenate`).
 */
export const OPERATIONAL_BRANCH_PERMISSIONS = {
  CREATE: "create:operational-branch",
  READ: "read:operational-branch",
  UPDATE: "update:operational-branch",
  DELETE: "delete:operational-branch",
  DEACTIVATE: "deactivate:operational-branch",
} as const satisfies Record<string, PermissionKey>
