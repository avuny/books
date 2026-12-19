import { APP_MODES } from "../modes/registry.js"
import { MODULE_LIST } from "../modules/derive.js"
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
 * HR resources (D-HR-22, issue #464): every registry resource whose
 * product module is an HR module (`hr_*`). Derived from the registry,
 * so a new HR resource is covered without editing the roles below.
 * No `hr_payroll` resources exist yet (#469): the payroll derivation
 * yields nothing today and picks payroll up automatically when it
 * lands.
 */
const HR_RESOURCES = MODULE_LIST.filter((m) =>
  m.spec.product.startsWith("hr_")
)

/** Allow statements for the HR resource/action pairs `keep` accepts. */
const hrStatements = (
  keep: (resource: string, action: string, product: string) => boolean
): PermissionStatement[] =>
  HR_RESOURCES.flatMap((m) =>
    m.permissions
      .filter((action) => keep(m.key, action, m.spec.product))
      .map((action) =>
        allow(
          m.key as PermissionStatement["resource"],
          action as PermissionStatement["action"]
        )
      )
  )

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
      "Manages members and invitations; can view roles, the organization and direct reports' HR records.",
    statements: [
      allow("organization", "read"),
      allow("organization_user", "*"),
      allow("organization_invitation", "*"),
      allow("role", "read"),
      // #1433 (avuny ruling, option A): mirror the HR "Manager"
      // read/list set so a team manager can see their own direct
      // reports. Read/list only — no approve, write, sensitive or
      // `read_all` grant; approvals stay with #1183's owner
      // proposal. `scope_direct_reports` is the only scope grant,
      // so the HR scope resolver bounds every one of these reads
      // to direct reports, never organisation-wide.
      ...hrStatements(
        (_resource, action) => action === "read" || action === "list"
      ),
      allow("hr_scope", "scope_direct_reports"),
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
  // HR system roles (D-HR-22, issue #464): seeded by the existing
  // seed sync, never auto-assigned; an admin assigns them. Each
  // carries exactly one `hr_scope` action, so the role editor shows
  // one scope grant, not all three.
  {
    name: "HR Admin",
    description:
      "Full HR access, including sensitive reads, across all employees.",
    statements: hrStatements(
      (resource, action) => resource !== "hr_scope" || action === "scope_all"
    ),
  },
  {
    name: "HR Officer",
    description:
      "Full HR access across all employees, except sensitive reads and payroll approval.",
    statements: hrStatements(
      (resource, action, product) =>
        action !== "read_sensitive" &&
        !(product === "hr_payroll" && action === "approve") &&
        (resource !== "hr_scope" || action === "scope_all")
    ),
  },
  {
    name: "Payroll Officer",
    description:
      "Payroll access across all employees, with employee read access.",
    statements: [
      // Empty until payroll resources exist (#469); see HR_RESOURCES.
      // `scope_all` is global: it widens only resources the actor can
      // already read, so combining this role with another widens that
      // role too — the assigning admin's choice, named here.
      ...hrStatements(
        (_resource, _action, product) => product === "hr_payroll"
      ),
      allow("employee", "read"),
      allow("employee", "list"),
      allow("hr_scope", "scope_all"),
    ],
  },
  {
    name: "Manager",
    description:
      "Read-only HR access for direct reports, plus self-service change requests.",
    statements: [
      // Read/list only: no sensitive reads and no write/approve
      // defaults (D-HR-22 specifies scope, not an action set; write
      // grants stay custom-role additions). `hr_self` read rides the
      // derivation; `decide` is excluded.
      ...hrStatements(
        (_resource, action) => action === "read" || action === "list"
      ),
      allow("hr_self", "request_change"),
      allow("hr_scope", "scope_direct_reports"),
    ],
  },
  {
    name: "Employee",
    description:
      "Read-only HR access to own records, plus self-service change requests.",
    statements: [
      ...hrStatements(
        (_resource, action) => action === "read" || action === "list"
      ),
      allow("hr_self", "request_change"),
      allow("hr_scope", "scope_own"),
    ],
  },
]
