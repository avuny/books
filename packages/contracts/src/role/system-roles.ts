import { APP_MODES } from "../modes/registry.js"
import { PERMISSION_CATALOG } from "./permission-catalog.js"
import type { PermissionStatement } from "./rbac.js"

export interface SystemRoleDefinition {
  name: string
  description: string
  statements: readonly PermissionStatement[]
}

const allow = (
  resource: PermissionStatement["resource"],
  action: PermissionStatement["action"]
): PermissionStatement => ({
  effect: "allow",
  resource,
  action,
  resourceId: "*",
})
const deny = (
  resource: PermissionStatement["resource"],
  action: PermissionStatement["action"]
): PermissionStatement => ({
  ...allow(resource, action),
  effect: "deny",
})

/**
 * System roles (roles.org_id IS NULL), synced by the `seed:roles` script.
 * Names are the identity: renaming one creates a new role, so treat them as stable keys.
 * Add new ones freely; removing one here never deletes it from the database.
 */
export const SYSTEM_ROLES: readonly SystemRoleDefinition[] = [
  {
    name: "Administrator",
    description: "Full access to everything except deleting the organization.",
    statements: [allow("*", "*"), deny("organization", "delete")],
  },
  {
    name: "Team manager",
    description:
      "Manages members and invitations; can view roles and the organization.",
    statements: [
      allow("organization", "read"),
      allow("organization_user", "*"),
      allow("organization_invitation", "*"),
      allow("role", "read"),
    ],
  },
  {
    name: "Viewer",
    description: "Read-only access everywhere.",
    statements: [
      allow("*", "read"),
      // `list` is its own action (no list/read aliasing in rbac.ts), so Viewer gets it for every
      // resource that has one. Derived from the registry: a new suite is covered without editing
      // this list. Sensitive reads (`read_sensitive`, `read_all`) are separate actions and stay off.
      ...PERMISSION_CATALOG.filter((e) => e.actions.includes("list")).map((e) =>
        allow(e.resource as PermissionStatement["resource"], "list")
      ),
      // Mode access (SPEC 4.6): derived from the registry, never a hard-coded list. A mode that
      // opts out of Viewer visibility (POS) and a planned or retired mode get no grant.
      ...APP_MODES.filter(
        (m) =>
          m.viewerDefaultAccess &&
          m.status !== "planned" &&
          m.status !== "retired"
      ).map((m): PermissionStatement => ({
        effect: "allow",
        resource: "mode",
        action: "access",
        resourceId: m.id,
      })),
    ],
  },
]
