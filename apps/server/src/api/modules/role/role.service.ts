import {
  catalogModeIds,
  findInvalidStatement,
  grantsAll,
  PERMISSION_CATALOG,
  ActivityLogAction,
  ROLE_AUDIT_EVENTS,
  type MemberRolesDto,
  type MyPermissionsDto,
  type PermissionCatalogResponse,
  type PermissionStatement,
  type RoleDto,
  type RoleModeCatalogResponse,
  type RoleOffsetListQuery,
  type RoleOffsetListResponse,
  type SetMemberRolesInput,
  type CreateRoleInput,
  type UpdateRoleInput,
  type OptionListQuery,
  type OptionListResponse,
  roleOptionCursorSchema,
} from "@avuny/contracts"
import { createHash } from "node:crypto"
import { decodeCursor, fail, ok, toCursorPage, type Result } from "@avuny/utils"
import { logger } from "@avuny/logger"
import { RoleErrorCode, type RoleErrorCode as Code } from "./role.errors.js"
import { toMemberRolesDto, toRoleDto, toRoleListItemDto } from "./role.mapper.js"
import type {
  ActivityLog,
  ActivityLogEntry,
  PlanFeatures,
  RoleRepository,
  RoleService,
  RoleServiceDeps,
} from "./role.types.js"
import { DummyActivityLog, DummyPlanFeatures } from "./testing.js"
import {
  emptyOrganizationModeCatalogSource,
  type OrganizationModeCatalog,
  type OrganizationModeCatalogSource,
} from "../shared/organization-mode-catalog.source.js"

/*
 * The mode ids a statement may name come from the organization's catalog (#1192) and nowhere else.
 * There is deliberately no registry fallback (#625 slice 4): when that catalog cannot be read, the
 * role editor offers no grantable modes and a save naming a mode is refused, rather than this
 * build's fixed list becoming a competing source of truth for what an organization may grant.
 */

export { DummyPlanFeatures, DummyActivityLog }
export type { PlanFeatures, ActivityLog, ActivityLogEntry, RoleService, RoleServiceDeps }

const Err = RoleErrorCode

/* ---------- internals ---------- */

type Failure = { failed: true; error: Code; msg: string }
const failure = (error: Code, msg: string): Failure => ({ failed: true, error, msg })
const isFailure = (v: unknown): v is Failure =>
  typeof v === "object" && v !== null && (v as Failure).failed === true
const toFail = (f: Failure) => fail({ error: f.error, msg: f.msg })

const MSG = {
  notFound: "Role not found",
  systemReadonly: "System roles cannot be changed or deleted",
  nameTaken: "A role with this name already exists",
  memberNotFound: "Member not found",
  // The published sentence is the locale/map one; this copy keeps the log line saying the same thing
  // as the response, and names all three rules so a log reader is not told the wrong one (#2166).
  escalation: "You cannot grant permissions you do not hold, assign a role to yourself, or change a role you hold yourself",
} as const

const keyOf = (s: { effect: string; resource: string; action: string; resourceId: string }) =>
  `${s.effect}|${s.resource}|${s.action}|${s.resourceId}`

/**
 * A stable fingerprint of a role's permission statements (#706).
 *
 * It exists for one question: does this role still mean what it meant when a grant was issued?
 * The inviter's authority is judged when an invitation is created and honored when it is accepted,
 * so the only thing that can have changed underneath the grant is the role itself. Sorted keys make
 * the hash independent of statement order and of row ids, so a re-seed that rewrites the same policy
 * fingerprints the same and a real change never does.
 */
const fingerprintOf = (
  statements: readonly { effect: string; resource: string; action: string; resourceId: string }[]
): string =>
  createHash("sha256")
    .update([...statements].map(keyOf).sort().join("\n"))
    .digest("hex")
const dedupe = <T extends { effect: string; resource: string; action: string; resourceId: string }>(
  list: readonly T[]
): T[] => [...new Map(list.map((s) => [keyOf(s), s])).values()]

function invalidPermission(
  list: readonly { resource: string; action: string; resourceId: string }[],
  knownModeIds?: Iterable<string>
): Failure | null {
  const bad = findInvalidStatement(list, knownModeIds ? { knownModeIds } : {})
  if (!bad) return null
  const s = list[bad.index]!
  return failure(
    Err.ROLE_INVALID_PERMISSION,
    `Invalid permission "${s.action}:${s.resource}" (${bad.reason})`
  )
}

/**
 * Authorization is enforced at the route with requirePermission(...); this service holds
 * the business rules (system roles are read-only, in-use roles cannot be deleted, no
 * privilege escalation when assigning roles).
 */
export function createRoleService(deps: RoleServiceDeps) {
  const repo = deps.repository
  const resolver = deps.resolver
  const features = deps.features ?? new DummyPlanFeatures()
  const activityLog = deps.activityLog ?? new DummyActivityLog()
  const catalogSource: OrganizationModeCatalogSource =
    deps.catalog ?? emptyOrganizationModeCatalogSource

  /**
   * The mode ids a statement may name for this organization: the modes its catalog offers, plus the
   * retired ids its assignments still carry. A retired mode is never offered, but a stored grant
   * naming one stays valid, so the next save of that role does not fail on a statement nobody
   * touched (SPEC 4.2 rule 4).
   *
   * An empty catalog is a real answer, not a failure: the organization has no application assigned,
   * so it has no mode a statement may name and the set is empty. That is deliberate. A grant that
   * named a mode this build knows but the organization does not own would pass here and go live
   * silently the day the application is assigned, which is exactly what unassigning is meant to
   * prevent. On update this judges only added or changed statements; a stored statement sent back
   * unchanged is left untouched rather than re-judged (#1402).
   *
   * A failed read fails closed (#625 slice 4): when `catalog()` rejects, the known set is empty,
   * so a save that adds or changes a mode statement is refused while the catalog is unreadable
   * instead of being judged against this build's registry. Unchanged stored statements are still
   * not re-judged (#1402), so an outage does not strip existing grants on an unrelated save.
   */
  async function knownModeIdsFor(orgId: string): Promise<readonly string[]> {
    let catalog: OrganizationModeCatalog
    try {
      catalog = await catalogSource.catalog(orgId)
    } catch (err) {
      logger.warn(
        { err, orgId },
        "organization mode catalog read failed, refusing new mode grants (fail closed)"
      )
      return []
    }
    return [...new Set([...catalogModeIds(catalog.entries), ...catalog.retiredModeIds])]
  }

  type Actor = Awaited<ReturnType<typeof resolver.resolve>>
  type TxArg = Parameters<typeof repo.listStatementsForRoles>[1]

  /**
   * The one role-grant policy (#706). Every path that gives somebody a role asks this and nothing
   * else decides whether a role may be granted: the roles route through `setMemberRoles`, invitation
   * creation before the mail goes out, and any future path that assigns a role.
   *
   * It keeps the invariants the staff-auth audit lists: only the owner bypasses the checks; a role can
   * only be held by an active `managed` member; a non-owner cannot change their own roles; and a
   * non-owner can only add roles whose allow-statements they already hold (`grantsAll`, so an explicit
   * DENY in their own grants is respected).
   *
   * `subject` is the member being granted to, when there is one. Invitation creation has no member
   * yet, so it passes the inviter as actor and no subject: the question there is only "may this person
   * hand out this role at all", and the answer is the one the roles route would give.
   */
  async function grantViolation(params: {
    orgId: string
    actorId: string
    addRoleIds: readonly string[]
    subject?: { userId: string | null; type: string; isActive: boolean }
    actor?: Actor
    tx?: TxArg
  }): Promise<Failure | null> {
    const { orgId, actorId, addRoleIds, subject, tx } = params
    if (subject && (subject.type !== "managed" || !subject.isActive))
      return failure(
        Err.ROLE_MEMBER_NOT_ASSIGNABLE,
        "Roles can only be assigned to active managed members"
      )
    if (!addRoleIds.length) return null
    const actor = params.actor ?? (await resolver.resolve(orgId, actorId))
    if (actor.kind === "owner") return null
    if (subject && subject.userId === actorId)
      return failure(
        Err.ROLE_ESCALATION_NOT_ALLOWED,
        MSG.escalation
      )
    const statementsByRole = await repo.listStatementsForRoles([...addRoleIds], tx)
    const escalates = addRoleIds.some(
      (id) => !grantsAll(actor, statementsByRole.get(id) ?? [])
    )
    if (escalates)
      return failure(
        Err.ROLE_ESCALATION_NOT_ALLOWED,
        MSG.escalation
      )
    return null
  }

  /**
   * The other half of the same policy (#2136): writing a role's statements is itself a grant.
   * `grantViolation` covers handing an existing role to somebody; this covers writing its contents,
   * which had no guard at all and let a holder of `update:role` turn a held role into `*:*`, or
   * replace the statements of a custom role it holds and drop the DENY that role was carrying.
   *
   * Only statements the actor does not already hold are judged, so a narrow administrator can still
   * save a role whose stored grants it does not hold itself - the same rule that keeps stored mode
   * grants out of validation (#1402). The owner bypasses, as everywhere else.
   */
  async function mintViolation(params: {
    orgId: string
    actorId: string
    statements: readonly PermissionStatement[]
    actor?: Actor
  }): Promise<Failure | null> {
    if (!params.statements.length) return null
    const actor = params.actor ?? (await resolver.resolve(params.orgId, params.actorId))
    if (actor.kind === "owner") return null
    if (actor.kind === "none")
      return failure(
        Err.ROLE_PERMISSION_DENIED,
        "You do not have permission to perform this action"
      )
    if (params.statements.every((s) => grantsAll(actor, [s]))) return null
    return failure(
      Err.ROLE_ESCALATION_NOT_ALLOWED,
      MSG.escalation
    )
  }

  /**
   * Whether the actor holds this role themselves. A non-owner who holds a role may not edit it
   * (#2136): `replaceStatements` rewrites the whole set, so an "edit" that only removes a DENY is
   * the same operation as dropping it, and a check that only looked at added statements would miss
   * exactly that.
   */
  async function holdsRole(params: {
    orgId: string
    actorId: string
    roleId: string
    tx?: TxArg
  }): Promise<boolean> {
    const membership = await repo.findMembership(params.orgId, params.actorId, params.tx)
    if (!membership) return false
    const held = await repo.listMemberRoles(membership.id, params.tx)
    return held.some((r) => r.id === params.roleId)
  }

  return {
    /** What the "create role" screen offers. */
    getCatalog(): Result<PermissionCatalogResponse, Code> {
      return ok({
        data: {
          resources: PERMISSION_CATALOG.map((e) => ({
            resource: e.resource,
            actions: [...e.actions],
            scopable: "scopable" in e ? Boolean(e.scopable) : false,
          })),
        },
        msg: "Permission catalog retrieved successfully",
      })
    },

    /**
     * What the role editor's Mode Access rows read (#735): the organization's own modes, each with
     * the application and published version that carry it, plus the retired ids its assignments
     * still name. The ids come from the same resolver that validates a statement, so the editor
     * cannot offer a mode the save path would reject, or hide one it would accept.
     *
     * A failed catalog read fails closed (#625 slice 4): `modeSource: "fallback"` with no modes
     * offered, never this build's registry. The editor renders the fallback notice over an empty
     * list and leaves stored statements untouched, so a failure cannot strip grants on the next
     * save — and cannot offer a mode the organization does not own either. An organization with
     * no application assigned is the other case, and it is a real answer: an empty catalog with
     * `modeSource: "catalog"`, so the screen can say so.
     */
    async getModeCatalog(orgId: string): Promise<Result<RoleModeCatalogResponse, Code>> {
      const resources = PERMISSION_CATALOG.map((e) => ({
        resource: e.resource,
        actions: [...e.actions],
        scopable: "scopable" in e ? Boolean(e.scopable) : false,
      }))

      let catalog: OrganizationModeCatalog
      try {
        catalog = await catalogSource.catalog(orgId)
      } catch (err) {
        logger.warn(
          { err, orgId },
          "organization mode catalog read failed, offering no grantable modes (fail closed)"
        )
        return ok({
          data: {
            resources,
            modes: [],
            retiredModeIds: [],
            modeSource: "fallback",
          },
          msg: "Mode catalog unavailable; no grantable modes offered",
        })
      }

      return ok({
        data: {
          resources,
          modes: catalog.entries.map((entry) => ({
            id: entry.modeId,
            label: { en: entry.labelEn, ar: entry.labelAr },
            isDefault: entry.isDefault,
            applicationKey: entry.applicationKey,
            // The application's own name, so the editor can say which application a row belongs to
            // when an organization owns more than one (#735 item 9). Null when the catalog row did
            // not carry a name, which the client renders as "no grouping" rather than a blank head.
            applicationLabel:
              entry.applicationLabelEn && entry.applicationLabelAr
                ? { en: entry.applicationLabelEn, ar: entry.applicationLabelAr }
                : null,
            versionNumber: entry.versionNumber,
            order: entry.order,
          })),
          retiredModeIds: [...catalog.retiredModeIds],
          modeSource: "catalog",
        },
        msg: "Permission and mode catalog retrieved successfully",
      })
    },

    async list(
      orgId: string,
      query: RoleOffsetListQuery
    ): Promise<Result<RoleOffsetListResponse, Code>> {
      const { rows, total } = await repo.list(orgId, query)
      return ok({
        data: {
          items: rows.map((r) => toRoleListItemDto(r.role, r)),
          page: query.page,
          pageSize: query.pageSize,
          total,
        },
        msg: "Roles retrieved successfully",
      })
    },

    async listOptions(
      orgId: string,
      query: OptionListQuery
    ): Promise<Result<OptionListResponse, Code>> {
      const rows = await repo.listOptions(orgId, {
        search: query.search,
        after: decodeCursor(query.cursor, roleOptionCursorSchema),
        limit: query.limit + 1,
      })

      const page = toCursorPage(rows, query.limit, (row) => ({
        custom: row.custom,
        name: row.name,
        id: row.id,
      }))

      return ok({
        data: {
          items: page.items.map((r) => ({ id: r.id, name: r.name })),
          nextCursor: page.nextCursor,
        },
        msg: "Role options retrieved successfully",
      })
    },

    async getById(orgId: string, roleId: string): Promise<Result<RoleDto, Code>> {
      const role = await repo.findVisibleById(orgId, roleId)
      if (!role) return fail({ error: Err.ROLE_NOT_FOUND, msg: MSG.notFound })
      const [statements, memberCount] = await Promise.all([
        repo.listStatements(role.id),
        repo.countOrgAssignments(orgId, role.id),
      ])
      return ok({ data: toRoleDto(role, statements, memberCount), msg: "Role retrieved" })
    },

    async create(
      actorId: string,
      orgId: string,
      input: CreateRoleInput
    ): Promise<Result<RoleDto, Code>> {
      if (!(await features.has(orgId, "customRoles")))
        return fail({
          error: Err.ROLE_FEATURE_NOT_AVAILABLE,
          msg: "Custom roles are not available on your plan",
        })
      const rawStatements = dedupe(input.permissions)
      const invalid = invalidPermission(rawStatements, await knownModeIdsFor(orgId))
      if (invalid) return toFail(invalid)
      const statements = rawStatements as PermissionStatement[]

      // A new role is nothing but new statements, so all of them are judged (#2136).
      const actor = await resolver.resolve(orgId, actorId)
      const minted = await mintViolation({ orgId, actorId, statements, actor })
      if (minted) return toFail(minted)

      const outcome = await repo.transaction(async (tx) => {
        await repo.lockOrgRoles(orgId, tx)
        if (await repo.nameTaken(orgId, input.name, undefined, tx))
          return failure(Err.ROLE_NAME_TAKEN, MSG.nameTaken)
        const res = await repo.insertRole(
          { orgId, name: input.name, description: input.description ?? null },
          tx
        )
        if (!res.ok) return failure(Err.ROLE_NAME_TAKEN, MSG.nameTaken)
        await repo.replaceStatements(res.row.id, statements, tx)
        return res.row
      })
      if (isFailure(outcome)) return toFail(outcome)

      await activityLog.log({
        action: ActivityLogAction.ROLE_CREATED,
        actorId,
        orgId,
        resourceId: outcome.id,
        metadata: { name: outcome.name, statements: statements.length },
      })
      return ok({ data: toRoleDto(outcome, statements, 0), msg: "Role created" })
    },

    async update(
      actorId: string,
      orgId: string,
      roleId: string,
      input: UpdateRoleInput
    ): Promise<Result<RoleDto, Code>> {
      if (!(await features.has(orgId, "customRoles")))
        return fail({
          error: Err.ROLE_FEATURE_NOT_AVAILABLE,
          msg: "Custom roles are not available on your plan",
        })
      const rawStatements = input.permissions ? dedupe(input.permissions) : undefined
      // The catalog read stays outside the transaction; the check itself runs inside, after the
      // read-only refusal and against the stored statements (#1402).
      const knownModeIds = rawStatements ? await knownModeIdsFor(orgId) : undefined
      const statements = rawStatements as PermissionStatement[] | undefined
      const actor = await resolver.resolve(orgId, actorId)

      const outcome = await repo.transaction(async (tx) => {
        await repo.lockOrgRoles(orgId, tx)
        const role = await repo.findVisibleById(orgId, roleId, tx)
        if (!role) return failure(Err.ROLE_NOT_FOUND, MSG.notFound)
        // A system role says what it means before any statement is judged (#1402): validating
        // first answered 422 about a permission when the real answer is that the role is
        // read-only, and a round-trip of its own mode grants can fail that check on an
        // organization with no application assigned.
        if (role.orgId === null) return failure(Err.ROLE_SYSTEM_READONLY, MSG.systemReadonly)
        // A role the actor holds is not theirs to rewrite: removing a statement from it is how a
        // DENY gets shed (#2136).
        if (actor.kind !== "owner" && (await holdsRole({ orgId, actorId, roleId, tx })))
          return failure(
            Err.ROLE_ESCALATION_NOT_ALLOWED,
            MSG.escalation
          )

        if (rawStatements) {
          // Only statements being added or changed are validated (#1402). A statement identical
          // to a stored one passes untouched: stored mode grants name modes from the catalog as
          // it was when they were granted, and re-judging them against today's catalog traps
          // the save (an unassigned organization has an empty catalog) or forces dropping a
          // grant nobody touched. New or changed statements still face the full check.
          const storedKeys = new Set((await repo.listStatements(roleId, tx)).map(keyOf))
          const changed = rawStatements.filter((s) => !storedKeys.has(keyOf(s)))
          const invalid = invalidPermission(changed, knownModeIds)
          if (invalid) return invalid
          const minted = await mintViolation({
            orgId,
            actorId,
            statements: changed as PermissionStatement[],
            actor,
          })
          if (minted) return minted
        }

        if (
          input.name !== undefined &&
          input.name !== role.name &&
          (await repo.nameTaken(orgId, input.name, roleId, tx))
        )
          return failure(Err.ROLE_NAME_TAKEN, MSG.nameTaken)

        const res = await repo.updateRole(
          roleId,
          {
            ...(input.name !== undefined && { name: input.name }),
            ...(input.description !== undefined && { description: input.description }),
          },
          tx
        )
        if (!res.ok)
          return failure(
            res.reason === "name_taken" ? Err.ROLE_NAME_TAKEN : Err.ROLE_NOT_FOUND,
            res.reason === "name_taken" ? MSG.nameTaken : MSG.notFound
          )
        if (statements) await repo.replaceStatements(roleId, statements, tx)
        const finalStatements = statements ?? (await repo.listStatements(roleId, tx))
        const memberCount = await repo.countOrgAssignments(orgId, roleId, tx)
        return { role: res.row, statements: finalStatements, memberCount }
      })
      if (isFailure(outcome)) return toFail(outcome)

      if (statements) await resolver.invalidateRole(roleId) // holders pick up the change now
      await activityLog.log({
        action: ActivityLogAction.ROLE_UPDATED,
        actorId,
        orgId,
        resourceId: roleId,
        metadata: { name: input.name, permissionsReplaced: !!statements },
      })
      return ok({
        data: toRoleDto(outcome.role, outcome.statements, outcome.memberCount),
        msg: "Role updated",
      })
    },

    async remove(
      actorId: string,
      orgId: string,
      roleId: string
    ): Promise<Result<{ id: string }, Code>> {
      const outcome = await repo.transaction(async (tx) => {
        await repo.lockOrgRoles(orgId, tx)
        const role = await repo.findVisibleById(orgId, roleId, tx)
        if (!role) return failure(Err.ROLE_NOT_FOUND, MSG.notFound)
        if (role.orgId === null) return failure(Err.ROLE_SYSTEM_READONLY, MSG.systemReadonly)
        if ((await repo.countAssignments(roleId, tx)) > 0)
          return failure(Err.ROLE_IN_USE, "This role is still assigned to members")
        const res = await repo.deleteRole(orgId, roleId, tx)
        if (!res.ok)
          return res.reason === "in_use"
            ? failure(Err.ROLE_IN_USE, "This role is still assigned to members")
            : failure(Err.ROLE_NOT_FOUND, MSG.notFound)
        return { name: role.name }
      })
      if (isFailure(outcome)) return toFail(outcome)

      await activityLog.log({
        action: ActivityLogAction.ROLE_DELETED,
        actorId,
        orgId,
        resourceId: roleId,
        metadata: { name: outcome.name },
      })
      return ok({ data: { id: roleId }, msg: "Role deleted" })
    },

    async getMemberRoles(
      orgId: string,
      memberId: string
    ): Promise<Result<MemberRolesDto, Code>> {
      const member = await repo.findMember(orgId, memberId)
      if (!member) return fail({ error: Err.ROLE_MEMBER_NOT_FOUND, msg: MSG.memberNotFound })
      return ok({
        data: toMemberRolesDto(member.id, await repo.listMemberRoles(member.id)),
        msg: "Member roles retrieved",
      })
    },

    /**
     * Replaces the member's roles with exactly `roleIds`.
     * Escalation guard: unless the actor is the owner, they cannot change their OWN roles
     * and can only ADD roles whose allow-statements they already hold themselves.
     */
    async setMemberRoles(
      actorId: string,
      orgId: string,
      memberId: string,
      input: SetMemberRolesInput
    ): Promise<Result<MemberRolesDto, Code>> {
      const roleIds = [...new Set(input.roleIds)]
      const actor = await resolver.resolve(orgId, actorId)

      const outcome = await repo.transaction(async (tx) => {
        await repo.lockOrgRoles(orgId, tx)
        const member = await repo.findMember(orgId, memberId, tx)
        if (!member) return failure(Err.ROLE_MEMBER_NOT_FOUND, MSG.memberNotFound)
        const found = await repo.findVisibleByIds(orgId, roleIds, tx)
        if (found.length !== roleIds.length)
          return failure(Err.ROLE_NOT_FOUND, MSG.notFound)

        const currentRoles = await repo.listMemberRoles(member.id, tx)
        const have = new Set(currentRoles.map((r) => r.id))
        const add = roleIds.filter((id) => !have.has(id))
        const remove = [...have].filter((id) => !roleIds.includes(id))

        // The shared policy (#706): member assignability, self-change and escalation in one place.
        const violation = await grantViolation({
          orgId,
          actorId,
          addRoleIds: add,
          subject: member,
          actor,
          tx,
        })
        if (violation) return violation

        if (!add.length && !remove.length) return { member, roles: currentRoles, add, remove }

        await repo.applyMemberRoles(
          { orgId, orgUserId: member.id, add, remove, assignedByUserId: actorId },
          tx
        )
        return { member, roles: found, add, remove }
      })
      if (isFailure(outcome)) return toFail(outcome)

      if (outcome.add.length || outcome.remove.length) {
        await resolver.invalidateMember(outcome.member.id)
        await activityLog.log({
          action: ActivityLogAction.ORGANIZATION_USER_ROLES_CHANGED,
          actorId,
          orgId,
          resourceId: outcome.member.id,
          metadata: { added: outcome.add, removed: outcome.remove },
        })
      }
      return ok({
        data: toMemberRolesDto(outcome.member.id, outcome.roles),
        msg: "Member roles updated",
      })
    },

    /** For the web app: sidebar items, buttons (see hasPermission in @avuny/contracts). */
    async myPermissions(
      userId: string,
      orgId: string
    ): Promise<Result<MyPermissionsDto, Code>> {
      const eff = await resolver.resolve(orgId, userId)
      if (eff.kind === "none")
        return fail({
          error: Err.ROLE_PERMISSION_DENIED,
          msg: "You do not have permission to perform this action",
        })
      return ok({
        data: {
          isOwner: eff.kind === "owner",
          statements: eff.kind === "member" ? eff.statements : [],
        },
        msg: "Permissions retrieved successfully",
      })
    },

    /**
     * Whether this actor may grant these roles in this organization (#706).
     *
     * Invitation creation asks this before any mail goes out, and the roles route asks the same
     * question through `setMemberRoles`. Authority is judged where the grant is issued.
     */
    async canGrantRoles(
      orgId: string,
      actorId: string,
      roleIds: readonly string[]
    ): Promise<Result<null, Code>> {
      const violation = await grantViolation({ orgId, actorId, addRoleIds: roleIds })
      return violation ? toFail(violation) : ok({ data: null, msg: "Role grant allowed" })
    },

    /**
     * A fingerprint of the role's statements, or null when the role is not visible in this
     * organization any more. Stored when a grant is issued so a later application can tell whether
     * the role still means what it meant (#706).
     */
    async roleStatementsFingerprint(
      orgId: string,
      roleId: string
    ): Promise<string | null> {
      const role = await repo.findVisibleById(orgId, roleId)
      if (!role) return null
      return fingerprintOf(await repo.listStatements(roleId))
    },

    /**
     * The one write path that gives a role without going through `setMemberRoles`, kept for the
     * invitation acceptance (#706). It is guarded here rather than only in its caller (#2136): the
     * member must exist in this organization, must be an active managed member (which also refuses
     * the owner row, where a role means nothing), and the role must be visible here. The caller's
     * own checks stay as they were; this is the guard that makes the service safe to call.
     */
    async assignRole(params: {
      orgId: string
      memberId: string
      roleId: string
      assignedByUserId?: string | null
    }): Promise<Result<null, Code>> {
      const member = await repo.findMember(params.orgId, params.memberId)
      if (!member) return fail({ error: Err.ROLE_MEMBER_NOT_FOUND, msg: MSG.memberNotFound })
      if (member.type !== "managed" || !member.isActive)
        return fail({
          error: Err.ROLE_MEMBER_NOT_ASSIGNABLE,
          msg: "Roles can only be assigned to active managed members",
        })
      const role = await repo.findVisibleById(params.orgId, params.roleId)
      if (!role) return fail({ error: Err.ROLE_NOT_FOUND, msg: MSG.notFound })
      await repo.applyMemberRoles({
        orgId: params.orgId,
        orgUserId: params.memberId,
        add: [params.roleId],
        remove: [],
        assignedByUserId: params.assignedByUserId ?? null,
      })
      await resolver.invalidateMember(params.memberId)
      return ok({ data: null, msg: "Role assigned" })
    },
  }
}
