import { and, asc, eq, ilike, inArray, isNull, ne, or, sql, type SQL } from "drizzle-orm"
import {
  organizationUserRoles,
  organizationUsers,
  rolePermissions,
  roles,
  type DB,
  type OrganizationUser,
  type Role,
  type Tx,
} from "@avuny/db"
import type { PermissionStatement } from "@avuny/contracts"
import { isForeignKeyViolation, isUniqueViolation } from "../shared/pg-errors.js"

// Index names from the roles schema
const ROLE_NAME_INDEXES = ["ux_role_org_name", "ux_role_system_name"] as const

type NewRole = typeof roles.$inferInsert


// Drizzle renders `${roles.id}` as a bare "id" in a single-table select, and inside these
// subqueries a bare "id" binds to the subquery's own table, so every count was 0 (audit B7).
// Qualify the outer column explicitly.
const OUTER_ROLE_ID = sql.raw('"roles"."id"')

export const permissionCountSql = () =>
  sql<number>`(select count(*)::int from ${rolePermissions} where ${rolePermissions.roleId} = ${OUTER_ROLE_ID})`

export const memberCountSql = (orgId: string) =>
  sql<number>`(select count(*)::int from ${organizationUserRoles} where ${organizationUserRoles.roleId} = ${OUTER_ROLE_ID} and ${organizationUserRoles.orgId} = ${orgId})`

export type RoleWriteResult =
  | { ok: true; row: Role }
  | { ok: false; reason: "name_taken" | "not_found" }

export type ListRolesFilter = {
  scope: "all" | "system" | "custom"
  search?: string
  page: number
  pageSize: number
}

const escapeLike = (s: string) => s.replace(/[\\%_]/g, (m) => `\\${m}`)
/** System roles plus the organization's own roles. */
const visibleTo = (orgId: string) => or(isNull(roles.orgId), eq(roles.orgId, orgId))!

/** Pure Drizzle access for roles, role_permissions and organization_user_roles. */
export function createRoleRepository({ db }: { db: DB }) {
  const exec = (tx?: Tx): DB | Tx => tx ?? db

  return {
    transaction<T>(fn: (tx: Tx) => Promise<T>): Promise<T> {
      return db.transaction(fn)
    },

    /** Serializes role writes and assignments of one organization (name checks, in-use checks). */
    async lockOrgRoles(orgId: string, tx: Tx): Promise<void> {
      await tx.execute(
        sql`select pg_advisory_xact_lock(hashtextextended(${`org_roles:${orgId}`}, 0))`
      )
    },

    /* ----- roles ----- */

    async findVisibleById(orgId: string, roleId: string, tx?: Tx): Promise<Role | null> {
      const [row] = await exec(tx)
        .select()
        .from(roles)
        .where(and(eq(roles.id, roleId), visibleTo(orgId)))
        .limit(1)
      return row ?? null
    },

    async findVisibleByIds(orgId: string, ids: string[], tx?: Tx): Promise<Role[]> {
      if (!ids.length) return []
      return exec(tx)
        .select()
        .from(roles)
        .where(and(inArray(roles.id, ids), visibleTo(orgId)))
    },

    /** Case-insensitive; system role names are reserved for every organization. */
    async nameTaken(
      orgId: string,
      name: string,
      excludeId: string | undefined,
      tx?: Tx
    ): Promise<boolean> {
      const conditions: SQL[] = [
        visibleTo(orgId),
        sql`lower(${roles.name}) = lower(${name})`,
      ]
      if (excludeId) conditions.push(ne(roles.id, excludeId))
      const [row] = await exec(tx)
        .select({ id: roles.id })
        .from(roles)
        .where(and(...conditions))
        .limit(1)
      return !!row
    },

    async list(
      orgId: string,
      f: ListRolesFilter,
      tx?: Tx
    ): Promise<{
      rows: { role: Role; permissionCount: number; memberCount: number }[]
      total: number
    }> {
      const conditions: SQL[] = [visibleTo(orgId)]
      if (f.scope === "system") conditions.push(isNull(roles.orgId))
      if (f.scope === "custom") conditions.push(eq(roles.orgId, orgId))
      if (f.search) conditions.push(ilike(roles.name, `%${escapeLike(f.search)}%`))
      const where = and(...conditions)

      const rows = await exec(tx)
        .select({
          role: roles,
          permissionCount: permissionCountSql(),
          memberCount: memberCountSql(orgId),
        })
        .from(roles)
        .where(where)
        .orderBy(sql`${roles.orgId} is not null`, asc(roles.name)) // system roles first
        .limit(f.pageSize)
        .offset((f.page - 1) * f.pageSize)
      const [counted] = await exec(tx)
        .select({ total: sql<number>`count(*)::int` })
        .from(roles)
        .where(where)
      return { rows, total: counted?.total ?? 0 }
    },

    async listOptions(
      orgId: string,
      f: {
        search?: string
        after: { custom: boolean; name: string; id: string } | null
        limit: number
      },
      tx?: Tx
    ): Promise<{ id: string; name: string; custom: boolean }[]> {
      // Same order as `list` (system roles first, then name), plus `id` so the sort key is unique.
      // That is what makes "continue after this row" exact.
      const custom = sql<boolean>`(${roles.orgId} is not null)`
      const conditions: SQL[] = [visibleTo(orgId)]
      // `ilike '%…%'` is fine for roles. On a big table, add a pg_trgm index on the name.
      if (f.search) conditions.push(ilike(roles.name, `%${escapeLike(f.search)}%`))
      if (f.after) {
        conditions.push(
          sql`(${custom}, ${roles.name}, ${roles.id}) > (${f.after.custom}::boolean, ${f.after.name}::text, ${f.after.id}::uuid)`
        )
      }
      return exec(tx)
        .select({ id: roles.id, name: roles.name, custom })
        .from(roles)
        .where(and(...conditions))
        .orderBy(asc(custom), asc(roles.name), asc(roles.id))
        .limit(f.limit)
    },

    async insertRole(values: NewRole, tx?: Tx): Promise<RoleWriteResult> {
      try {
        const [row] = await exec(tx).insert(roles).values(values).returning()
        return row ? { ok: true, row } : { ok: false, reason: "not_found" }
      } catch (err) {
        if (isUniqueViolation(err, ROLE_NAME_INDEXES))
          return { ok: false, reason: "name_taken" }
        throw err
      }
    },

    async updateRole(
      roleId: string,
      patch: { name?: string; description?: string | null },
      tx?: Tx
    ): Promise<RoleWriteResult> {
      try {
        const [row] = await exec(tx)
          .update(roles)
          .set({ ...patch, updatedAt: new Date() }) // always bump, also for permission-only edits
          .where(eq(roles.id, roleId))
          .returning()
        return row ? { ok: true, row } : { ok: false, reason: "not_found" }
      } catch (err) {
        if (isUniqueViolation(err, ROLE_NAME_INDEXES))
          return { ok: false, reason: "name_taken" }
        throw err
      }
    },

    async deleteRole(
      orgId: string,
      roleId: string,
      tx?: Tx
    ): Promise<{ ok: true } | { ok: false; reason: "in_use" | "not_found" }> {
      try {
        const rows = await exec(tx)
          .delete(roles)
          .where(and(eq(roles.id, roleId), eq(roles.orgId, orgId)))
          .returning({ id: roles.id })
        return rows.length ? { ok: true } : { ok: false, reason: "not_found" }
      } catch (err) {
        if (isForeignKeyViolation(err)) return { ok: false, reason: "in_use" }
        throw err
      }
    },

    /* ----- statements ----- */

    async listStatements(roleId: string, tx?: Tx): Promise<PermissionStatement[]> {
      return exec(tx)
        .select({
          effect: rolePermissions.effect,
          resource: rolePermissions.resource,
          action: rolePermissions.action,
          resourceId: rolePermissions.resourceId,
        })
        .from(rolePermissions)
        .where(eq(rolePermissions.roleId, roleId))
        .orderBy(asc(rolePermissions.resource), asc(rolePermissions.action))
    },

    async listStatementsForRoles(
      roleIds: string[],
      tx?: Tx
    ): Promise<Map<string, PermissionStatement[]>> {
      const byRole = new Map<string, PermissionStatement[]>()
      if (!roleIds.length) return byRole
      const rows = await exec(tx)
        .select({
          roleId: rolePermissions.roleId,
          effect: rolePermissions.effect,
          resource: rolePermissions.resource,
          action: rolePermissions.action,
          resourceId: rolePermissions.resourceId,
        })
        .from(rolePermissions)
        .where(inArray(rolePermissions.roleId, roleIds))
      for (const { roleId, ...s } of rows) {
        const list = byRole.get(roleId) ?? []
        list.push(s)
        byRole.set(roleId, list)
      }
      return byRole
    },

    /** Full replace: a role's statements are small and have no outside references. */
    async replaceStatements(
      roleId: string,
      statements: readonly PermissionStatement[],
      tx?: Tx
    ): Promise<void> {
      await exec(tx).delete(rolePermissions).where(eq(rolePermissions.roleId, roleId))
      if (statements.length)
        await exec(tx)
          .insert(rolePermissions)
          .values(statements.map((s) => ({ roleId, ...s })))
    },

    /* ----- assignments ----- */

    async countAssignments(roleId: string, tx?: Tx): Promise<number> {
      const [row] = await exec(tx)
        .select({ total: sql<number>`count(*)::int` })
        .from(organizationUserRoles)
        .where(eq(organizationUserRoles.roleId, roleId))
      return row?.total ?? 0
    },

    async countOrgAssignments(orgId: string, roleId: string, tx?: Tx): Promise<number> {
      const [row] = await exec(tx)
        .select({ total: sql<number>`count(*)::int` })
        .from(organizationUserRoles)
        .where(
          and(eq(organizationUserRoles.roleId, roleId), eq(organizationUserRoles.orgId, orgId))
        )
      return row?.total ?? 0
    },

    async findMember(orgId: string, memberId: string, tx?: Tx): Promise<OrganizationUser | null> {
      const [row] = await exec(tx)
        .select()
        .from(organizationUsers)
        .where(and(eq(organizationUsers.orgId, orgId), eq(organizationUsers.id, memberId)))
        .limit(1)
      return row ?? null
    },

    /** The user's LIVE membership in this organization — a removed row is history, not a member. */
    async findMembership(orgId: string, userId: string, tx?: Tx): Promise<OrganizationUser | null> {
      const [row] = await exec(tx)
        .select()
        .from(organizationUsers)
        .where(
          and(
            eq(organizationUsers.orgId, orgId),
            eq(organizationUsers.userId, userId),
            isNull(organizationUsers.removedAt)
          )
        )
        .limit(1)
      return row ?? null
    },

    async listMemberRoles(orgUserId: string, tx?: Tx): Promise<Role[]> {
      const rows = await exec(tx)
        .select({ role: roles })
        .from(organizationUserRoles)
        .innerJoin(roles, eq(roles.id, organizationUserRoles.roleId))
        .where(eq(organizationUserRoles.orgUserId, orgUserId))
        .orderBy(asc(roles.name))
      return rows.map((r) => r.role)
    },

    /**
     * Effective statements of a member = union over all their roles, plus whether every role
     * behind them is a global system role (#735).
     *
     * Both answers come from one query on purpose. The resolver runs on every screen load, and a
     * second read for the role scope would be a second round trip for a fact that is already in
     * the join. The left join keeps a role with no statements visible, so a member holding only
     * an empty custom role is still told apart from one holding only system roles.
     */
    async listMemberPermissionBundle(
      orgUserId: string,
      tx?: Tx
    ): Promise<{ statements: PermissionStatement[]; onlySystemRoles: boolean }> {
      const rows = await exec(tx)
        .select({
          orgId: roles.orgId,
          effect: rolePermissions.effect,
          resource: rolePermissions.resource,
          action: rolePermissions.action,
          resourceId: rolePermissions.resourceId,
        })
        .from(organizationUserRoles)
        .innerJoin(roles, eq(roles.id, organizationUserRoles.roleId))
        .leftJoin(rolePermissions, eq(rolePermissions.roleId, organizationUserRoles.roleId))
        .where(eq(organizationUserRoles.orgUserId, orgUserId))

      const statements = rows
        .filter((row) => row.effect !== null)
        .map((row) => ({
          effect: row.effect as PermissionStatement["effect"],
          resource: row.resource as PermissionStatement["resource"],
          action: row.action as PermissionStatement["action"],
          resourceId: row.resourceId as PermissionStatement["resourceId"],
        }))
      return {
        statements,
        // `roles.org_id IS NULL` is what makes a role global (see the roles table comment).
        onlySystemRoles: rows.length > 0 && rows.every((row) => row.orgId === null),
      }
    },

    async listAssignedOrgUserIds(roleId: string, tx?: Tx): Promise<string[]> {
      const rows = await exec(tx)
        .select({ id: organizationUserRoles.orgUserId })
        .from(organizationUserRoles)
        .where(eq(organizationUserRoles.roleId, roleId))
      return rows.map((r) => r.id)
    },

    async applyMemberRoles(
      p: {
        orgId: string
        orgUserId: string
        add: string[]
        remove: string[]
        assignedByUserId?: string | null
      },
      tx?: Tx
    ): Promise<void> {
      if (p.remove.length)
        await exec(tx)
          .delete(organizationUserRoles)
          .where(
            and(
              eq(organizationUserRoles.orgUserId, p.orgUserId),
              inArray(organizationUserRoles.roleId, p.remove)
            )
          )
      if (p.add.length)
        await exec(tx)
          .insert(organizationUserRoles)
          .values(
            p.add.map((roleId) => ({
              orgId: p.orgId,
              orgUserId: p.orgUserId,
              roleId,
              assignedByUserId: p.assignedByUserId ?? null,
            }))
          )
          .onConflictDoNothing()
    },
  }
}

export type RoleRepository = ReturnType<typeof createRoleRepository>
