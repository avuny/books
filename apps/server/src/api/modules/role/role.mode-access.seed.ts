import { inArray, isNotNull } from "drizzle-orm"
import { rolePermissions, roles, type DB } from "@avuny/db"
import type { PermissionStatement } from "@avuny/contracts"
import { createOrganizationModeCatalogSource } from "../shared/organization-mode-catalog.source.js"
import {
  formatModeAccessPlan,
  planModeAccessBackfill,
  type ModeAccessPlan,
  type RoleWithStatements,
} from "./role.mode-access.js"

/**
 * Reads every custom role with its statements and its organization's assigned mode
 * catalog (#625 slice 3, G5-2), so the planner can refuse a new grant for a mode the
 * organization is not assigned. Read-only: the preflight is this plus
 * `planModeAccessBackfill`, and it never writes. A catalog read failure rejects the
 * whole preflight rather than planning against an unknown catalog.
 */
export async function loadCustomRolesWithStatements(
  db: DB
): Promise<RoleWithStatements[]> {
  const rows = await db
    .select({ id: roles.id, name: roles.name, orgId: roles.orgId })
    .from(roles)
    .where(isNotNull(roles.orgId))
  if (rows.length === 0) return []

  const statements = await db
    .select({
      roleId: rolePermissions.roleId,
      effect: rolePermissions.effect,
      resource: rolePermissions.resource,
      action: rolePermissions.action,
      resourceId: rolePermissions.resourceId,
    })
    .from(rolePermissions)
    .where(
      inArray(
        rolePermissions.roleId,
        rows.map((r) => r.id)
      )
    )

  const byRole = new Map<string, PermissionStatement[]>()
  for (const s of statements) {
    const list = byRole.get(s.roleId) ?? []
    list.push({
      effect: s.effect,
      resource: s.resource,
      action: s.action,
      resourceId: s.resourceId,
    } as PermissionStatement)
    byRole.set(s.roleId, list)
  }

  const catalogSource = createOrganizationModeCatalogSource({ db })
  const assignedByOrg = new Map<string, string[]>()
  for (const orgId of new Set(rows.map((r) => r.orgId))) {
    if (!orgId) continue
    const catalog = await catalogSource.catalog(orgId)
    assignedByOrg.set(
      orgId,
      catalog.entries.map((entry) => entry.modeId)
    )
  }

  return rows.map((r) => ({
    roleId: r.id,
    name: r.name,
    orgId: r.orgId,
    statements: byRole.get(r.id) ?? [],
    assignedModeIds: r.orgId ? (assignedByOrg.get(r.orgId) ?? []) : [],
  }))
}

/** The read-only preflight (P2-09). Prints what the backfill would add and changes nothing. */
export async function preflightModeAccessBackfill(
  db: DB
): Promise<ModeAccessPlan> {
  return planModeAccessBackfill(await loadCustomRolesWithStatements(db))
}

export interface BackfillResult {
  plan: ModeAccessPlan
  rolesChanged: number
  statementsAdded: number
  /** True when the run refused to write because a role would exceed ROLE_MAX_STATEMENTS. */
  blocked: boolean
}

/**
 * Idempotent backfill (P2-10). Appends only `access:mode` allows; never edits, removes or
 * broadens an existing statement. A second run finds nothing to add. Refuses to write anything
 * when the preflight reports a cap breach, so a half-migrated fleet cannot happen.
 *
 * The permission resolver caches statements for 60 seconds (`role.permissions.ts`) and this
 * deployment wires a no-op cache, so a write needs no extra invalidation; where a real cache is
 * configured, `invalidateRole` on role writes covers it and the TTL bounds the rest.
 */
export async function applyModeAccessBackfill(
  db: DB,
  options: { apply: boolean }
): Promise<BackfillResult> {
  const plan = await preflightModeAccessBackfill(db)
  if (!options.apply || plan.capExceeded)
    return {
      plan,
      rolesChanged: 0,
      statementsAdded: 0,
      blocked: plan.capExceeded,
    }

  let rolesChanged = 0
  let statementsAdded = 0
  for (const role of plan.roles) {
    if (role.additions.length === 0) continue
    await db.transaction(async (tx) => {
      await tx.insert(rolePermissions).values(
        role.additions.map((s) => ({
          roleId: role.roleId,
          effect: s.effect,
          resource: s.resource,
          action: s.action,
          resourceId: s.resourceId,
        }))
      )
    })
    rolesChanged += 1
    statementsAdded += role.additions.length
  }
  return { plan, rolesChanged, statementsAdded, blocked: false }
}

/** `pnpm --filter @avuny/books-server backfill:mode-access [-- --apply]` */
export async function runModeAccessBackfillCli(db: DB, argv: string[]) {
  const apply = argv.includes("--apply")
  const result = await applyModeAccessBackfill(db, { apply })
  console.log(formatModeAccessPlan(result.plan))
  if (result.blocked) {
    console.error("Nothing written: fix the roles listed above first.")
    return 1
  }
  if (!apply) {
    console.log(
      `Dry run: nothing written. Re-run with --apply to add ${result.plan.totalAdditions} statement(s) to ${result.plan.rolesChanged} role(s).`
    )
    return 0
  }
  console.log(
    `Applied: ${result.statementsAdded} statement(s) across ${result.rolesChanged} role(s).`
  )
  return 0
}
