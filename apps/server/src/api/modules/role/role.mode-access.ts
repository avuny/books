import {
  APP_MODES,
  findDestination,
  MODE_RESOURCE,
  MODE_ACTION,
  PERMISSION_WILDCARD,
  ROLE_MAX_STATEMENTS,
  type PermissionStatement,
} from "@avuny/contracts"

/**
 * Custom-role backfill for mode access (SPEC 4.8, P2-09/P2-10).
 *
 * A custom role written before App Modes has business statements but no `access:mode` grants, so
 * enforcing mode access would hide workspaces its members see today. This derives the modes a role
 * currently reaches through its collection-level navigation permissions and adds one explicit
 * `allow access:mode <id>` per mode.
 *
 * Rules (SPEC 4.8):
 *  - read-only preflight first: `planModeAccessBackfill` writes nothing,
 *  - deny wins: a role that denies a mode is never granted it,
 *  - a wildcard `access:mode` grant already covers every mode, so nothing is added for it,
 *  - planned or unreleased modes are never granted, and POS is never inferred: it is beta, it is
 *    closed to Viewer by default, and its terminal takes money. A role that may read sales invoices
 *    should not silently gain the POS workspace,
 *  - existing statements are never rewritten, removed or broadened,
 *  - a mode is granted only when it is in the role organization's assigned catalog (#625
 *    slice 3, G5-2): the migration must not write a new grant for a mode the organization
 *    is not assigned, the same rule the role save path enforces (BA-D10). An unknown or
 *    empty catalog grants nothing and the skipped modes are named in the plan notes,
 *  - ROLE_MAX_STATEMENTS is checked before any write; a role that would exceed it is reported and
 *    left untouched rather than partially written,
 *  - running the backfill twice adds nothing the second time.
 */

export interface RoleWithStatements {
  roleId: string
  name: string
  orgId: string | null
  statements: readonly PermissionStatement[]
  /**
   * Mode ids in the organization's assigned catalog (active assignments, pinned published
   * versions). The planner intersects reachable modes with this set; when it is absent the
   * catalog is unknown and nothing is granted, so a caller that forgets to load it cannot
   * pre-grant an unassigned mode.
   */
  assignedModeIds?: readonly string[]
}

export interface ModeAccessRolePlan {
  roleId: string
  name: string
  orgId: string | null
  /** Statements to append, in registry order. Empty when the role needs nothing. */
  additions: PermissionStatement[]
  /** Mode IDs being granted, for the report. */
  modes: string[]
  /** Why a mode was skipped, or why the whole role is left alone. */
  notes: string[]
  /** True when the role would exceed ROLE_MAX_STATEMENTS; `additions` is then empty. */
  capExceeded: boolean
}

export interface ModeAccessPlan {
  roles: ModeAccessRolePlan[]
  /** Roles that need at least one new statement. */
  rolesChanged: number
  totalAdditions: number
  /** Roles left untouched because they already cover every mode they reach. */
  rolesUnchanged: number
  /** True when any role exceeds the statement cap: the run must not write anything. */
  capExceeded: boolean
}

/** POS is opt-in: never derived from business permissions. */
const NEVER_INFERRED_MODES = new Set<string>(["pos"])

const allows = (s: PermissionStatement) => s.effect === "allow"
const coversMode = (s: PermissionStatement) =>
  s.resource === MODE_RESOURCE && s.action === MODE_ACTION

/** Modes a role reaches today through a collection-level navigation permission. */
function reachableModes(statements: readonly PermissionStatement[]): string[] {
  const collectionAllows = statements.filter(
    (s) => allows(s) && s.resourceId === PERMISSION_WILDCARD
  )
  const reached: string[] = []
  for (const mode of APP_MODES) {
    if (mode.status === "planned" || mode.status === "retired") continue
    if (NEVER_INFERRED_MODES.has(mode.id)) continue
    // Unreleased: no destination has a web page yet, so no permission reaches it today.
    if (!mode.destinations.some((d) => d.ready.web)) continue
    const opens = mode.destinations.some((d) =>
      d.permissionKeys.some((key) => {
        const [action, resource] = key.split(":")
        return collectionAllows.some(
          (s) =>
            (s.resource === PERMISSION_WILDCARD ||
              s.resource === resource?.replace(/-/g, "_")) &&
            (s.action === PERMISSION_WILDCARD || s.action === action)
        )
      })
    )
    if (opens) reached.push(mode.id)
  }
  return reached
}

export function planModeAccessBackfill(
  roles: readonly RoleWithStatements[]
): ModeAccessPlan {
  const plans: ModeAccessRolePlan[] = roles.map((role) => {
    const base: ModeAccessRolePlan = {
      roleId: role.roleId,
      name: role.name,
      orgId: role.orgId,
      additions: [],
      modes: [],
      notes: [],
      capExceeded: false,
    }
    // System roles are synced exactly from SYSTEM_ROLES by `seed:roles`; never touched here.
    if (role.orgId === null)
      return { ...base, notes: ["system role: owned by seed:roles"] }

    const modeStatements = role.statements.filter(coversMode)
    if (
      modeStatements.some(
        (s) => allows(s) && s.resourceId === PERMISSION_WILDCARD
      )
    )
      return {
        ...base,
        notes: ["wildcard access:mode already covers every mode"],
      }

    const additions: PermissionStatement[] = []
    for (const modeId of reachableModes(role.statements)) {
      const denied = modeStatements.some(
        (s) =>
          s.effect === "deny" &&
          (s.resourceId === modeId || s.resourceId === PERMISSION_WILDCARD)
      )
      if (denied) {
        base.notes.push(
          `${modeId}: denied by an existing statement, left denied`
        )
        continue
      }
      const already = modeStatements.some(
        (s) => allows(s) && s.resourceId === modeId
      )
      if (already) continue
      if (!role.assignedModeIds?.includes(modeId)) {
        base.notes.push(
          `${modeId}: not in the organization's assigned catalog, left ungranted`
        )
        continue
      }
      additions.push({
        effect: "allow",
        resource: MODE_RESOURCE,
        action: MODE_ACTION,
        resourceId: modeId,
      })
    }

    if (additions.length === 0) return base

    if (role.statements.length + additions.length > ROLE_MAX_STATEMENTS) {
      return {
        ...base,
        notes: [
          ...base.notes,
          `would reach ${role.statements.length + additions.length} statements, over the cap of ${ROLE_MAX_STATEMENTS}: left untouched, split the role or drop unused grants first`,
        ],
        capExceeded: true,
      }
    }

    return {
      ...base,
      additions,
      modes: additions.map((a) => a.resourceId),
    }
  })

  const changed = plans.filter((p) => p.additions.length > 0)
  return {
    roles: plans,
    rolesChanged: changed.length,
    totalAdditions: changed.reduce((n, p) => n + p.additions.length, 0),
    rolesUnchanged: plans.length - changed.length,
    capExceeded: plans.some((p) => p.capExceeded),
  }
}

/** Human-readable preflight report: what would change, per role, and what is left alone. */
export function formatModeAccessPlan(plan: ModeAccessPlan): string {
  const lines: string[] = [
    `custom-role mode-access preflight: ${plan.rolesChanged} role(s) need ${plan.totalAdditions} statement(s), ${plan.rolesUnchanged} unchanged`,
  ]
  if (plan.capExceeded)
    lines.push(
      "BLOCKED: at least one role would exceed ROLE_MAX_STATEMENTS. Nothing may be written until it is resolved."
    )
  for (const role of plan.roles) {
    const head = `- ${role.name} (${role.roleId}, org ${role.orgId ?? "system"})`
    if (role.additions.length > 0)
      lines.push(`${head}: + ${role.modes.join(", ")}`)
    else lines.push(`${head}: no change`)
    for (const note of role.notes) lines.push(`    ${note}`)
  }
  return lines.join("\n")
}

/** Destination that opens a mode, for the report's "what this unlocks" column. */
export function firstDestinationOfMode(modeId: string): string | undefined {
  const mode = APP_MODES.find((m) => m.id === modeId)
  const destination = mode?.destinations.find((d) => d.ready.web)
  return destination ? findDestination(destination.id)?.route : undefined
}
