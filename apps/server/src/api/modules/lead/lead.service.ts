import { decodeCursor, fail, ok, toCursorPage, type Result } from "@avuny/utils"
import {
  LEAD_AUDIT_EVENTS,
  LeadErrorCode,
  LeadOptionCursorSchema,
  type CreateLeadInput,
  type DeleteLeadResponse,
  type LeadDto,
  type LeadOffsetListQuery,
  type LeadOffsetListResponse,
  type LeadOptionsQuery,
  type LeadStatus,
  type UpdateLeadInput,
} from "@avuny/contracts/lead"
import {
  RoleErrorCode,
  type ActivityLogAction,
  type OptionListResponse,
  type PermissionKey,
} from "@avuny/contracts"
import { toLeadDto, toLeadListItemDto } from "./lead.mapper.js"
import { LEAD_PERMISSIONS as P } from "./lead.permissions.js"
import type { LeadPatch } from "./lead.repository.js"
import { patchHasStatus } from "./lead.rules.js"
import type { LeadServiceDeps } from "./lead.types.js"

type Code = LeadErrorCode | RoleErrorCode

type Failure = { ok: false; error: Code; msg: string }

type Outcome<T> = { ok: true; value: T } | Failure

const stop = (error: Code, msg: string): Failure => ({
  ok: false as const,
  error,
  msg,
})

const forbidden = (): Failure => ({
  ok: false as const,
  error: RoleErrorCode.ROLE_PERMISSION_DENIED,
  msg: "You do not have permission to perform this action",
})

const moduleDisabled = (): Failure => ({
  ok: false as const,
  error: LeadErrorCode.CRM_MODULE_DISABLED,
  msg: "CRM is disabled for this organization",
})

const notFound = (): Failure => ({
  ok: false as const,
  error: LeadErrorCode.CRM_LEAD_NOT_FOUND,
  msg: "Lead not found",
})

const toFailure = (outcome: Failure) =>
  fail({ error: outcome.error, msg: outcome.msg })

export function createLeadService(deps: LeadServiceDeps) {
  const repo = deps.repository

  const can = (actorId: string, action: PermissionKey, orgId: string) =>
    deps.permissions.check({ userId: actorId }, action, {
      resourceId: orgId,
      orgId,
    })

  /**
   * Service-level module gate (LP0: no requireModule helper). Permission
   * is checked BEFORE the gate. Reads are not gated — only writes.
   */
  const assertModuleEnabled = async (
    orgId: string
  ): Promise<Outcome<true>> => {
    const states = await deps.modules.getModuleStates(orgId)
    if (states["crm"] !== "enabled") return moduleDisabled()
    return { ok: true as const, value: true as const }
  }

  const audit = (
    orgId: string,
    actorId: string,
    action: ActivityLogAction,
    resourceId: string,
    metadata?: Record<string, unknown>
  ) => deps.activityLog.log({ orgId, actorId, action, resourceId, metadata })

  /* ------------------------------------------------------------------ create */

  async function create(
    actorId: string,
    orgId: string,
    input: CreateLeadInput
  ): Promise<Result<LeadDto, Code>> {
    if (!(await can(actorId, P.CREATE, orgId))) return toFailure(forbidden())
    const gate = await assertModuleEnabled(orgId)
    if (!gate.ok) return toFailure(gate)

    // LEAD-R2: creating a Lead creates no Party and touches no Party table.
    const row = await repo.transaction(async (tx) => {
      return repo.insert(
        orgId,
        {
          ownerId: input.ownerId,
          companyName: input.companyName ?? null,
          contactName: input.contactName,
          email: input.email ?? null,
          phone: input.phone ?? null,
          source: input.source ?? null,
          // Initial status is always NEW, set by the service (LEAD-R3).
          status: "NEW",
          disqualifiedReason: null,
          convertedPartyId: null,
        },
        tx
      )
    })

    const dto = toLeadDto(row)
    await audit(orgId, actorId, LEAD_AUDIT_EVENTS.CREATED, dto.id)
    return ok({ data: dto, msg: "Lead created" })
  }

  /* ------------------------------------------------------------------ get */

  async function get(
    actorId: string,
    orgId: string,
    id: string
  ): Promise<Result<LeadDto, Code>> {
    if (!(await can(actorId, P.READ, orgId))) return toFailure(forbidden())

    const row = await repo.findById(orgId, id)
    if (!row) return toFailure(notFound())
    return ok({ data: toLeadDto(row), msg: "Lead retrieved" })
  }

  /* ------------------------------------------------------------------ list */

  async function list(
    actorId: string,
    orgId: string,
    query: LeadOffsetListQuery
  ): Promise<Result<LeadOffsetListResponse, Code>> {
    if (!(await can(actorId, P.LIST, orgId))) return toFailure(forbidden())

    const { rows, total } = await repo.list(orgId, {
      status: query.status,
      ownerId: query.ownerId,
      source: query.source,
      search: query.search || undefined,
      page: query.page,
      pageSize: query.pageSize,
    })
    return ok({
      data: {
        items: rows.map(toLeadListItemDto),
        page: query.page,
        pageSize: query.pageSize,
        total,
      },
      msg: "Leads retrieved",
    })
  }

  /* ------------------------------------------------------------------ listOptions */

  async function listOptions(
    actorId: string,
    orgId: string,
    query: LeadOptionsQuery
  ): Promise<Result<OptionListResponse, Code>> {
    if (!(await can(actorId, P.LIST, orgId))) return toFailure(forbidden())

    const after = decodeCursor(query.cursor, LeadOptionCursorSchema)
    const rows = await repo.listOptions(orgId, {
      search: query.search,
      after,
      limit: query.limit + 1,
    })
    const page = toCursorPage(rows, query.limit, (row) => ({
      name: row.sortKey,
      id: row.id,
    }))
    return ok({
      data: {
        items: page.items.map((r) => ({ id: r.id, name: r.name })),
        nextCursor: page.nextCursor,
      },
      msg: "Lead options retrieved",
    })
  }

  /* ------------------------------------------------------------------ update */

  async function update(
    actorId: string,
    orgId: string,
    id: string,
    input: UpdateLeadInput,
    raw?: unknown
  ): Promise<Result<LeadDto, Code>> {
    if (!(await can(actorId, P.UPDATE, orgId))) return toFailure(forbidden())
    const gate = await assertModuleEnabled(orgId)
    if (!gate.ok) return toFailure(gate)

    // LEAD-R7: a status field in the patch is rejected, even though
    // UpdateLeadSchema strips it. The route passes the raw body.
    if (patchHasStatus(raw ?? input)) {
      return toFailure(
        stop(
          LeadErrorCode.CRM_INVALID_TRANSITION,
          "Lead status can only change through qualify, disqualify, convert or reopen"
        )
      )
    }

    const outcome = await repo.transaction(
      async (tx): Promise<Outcome<LeadDto>> => {
        const current = await repo.findById(orgId, id, tx, { lock: true })
        if (!current) return notFound()

        const patch: LeadPatch = {}
        if (input.ownerId !== undefined) patch.ownerId = input.ownerId
        if (input.companyName !== undefined)
          patch.companyName = input.companyName
        if (input.contactName !== undefined)
          patch.contactName = input.contactName
        if (input.email !== undefined) patch.email = input.email
        if (input.phone !== undefined) patch.phone = input.phone
        if (input.source !== undefined) patch.source = input.source

        const updated = await repo.update(orgId, id, patch, tx)
        if (!updated) return notFound()
        return { ok: true, value: toLeadDto(updated) }
      }
    )

    if (!outcome.ok) return toFailure(outcome)
    await audit(orgId, actorId, LEAD_AUDIT_EVENTS.UPDATED, id, {
      changedFields: Object.keys(input).filter(
        (k) => input[k as keyof UpdateLeadInput] !== undefined
      ),
    })
    return ok({ data: outcome.value, msg: "Lead updated" })
  }

  /* ------------------------------------------------------------------ delete */

  async function remove(
    actorId: string,
    orgId: string,
    id: string
  ): Promise<Result<DeleteLeadResponse, Code>> {
    if (!(await can(actorId, P.DELETE, orgId))) return toFailure(forbidden())
    const gate = await assertModuleEnabled(orgId)
    if (!gate.ok) return toFailure(gate)

    const outcome = await repo.transaction(
      async (tx): Promise<Outcome<{ id: string; status: LeadStatus }>> => {
        const current = await repo.findById(orgId, id, tx, { lock: true })
        if (!current) return notFound()

        // SPEC §5.3: rejected when the Lead has Opportunities. The check
        // is a stub returning 0 until the Deal split lands (no
        // crm_opportunities table yet); the interim error is
        // CRM_INVALID_TRANSITION — no dedicated code exists in LeadErrorCode.
        const opportunities = await repo.countOpportunities(orgId, id, tx)
        if (opportunities > 0) {
          return stop(
            LeadErrorCode.CRM_INVALID_TRANSITION,
            "This lead has opportunities and cannot be deleted"
          )
        }

        const deleted = await repo.softDelete(orgId, id, tx)
        if (!deleted) return notFound()
        return { ok: true, value: { id, status: current.status as LeadStatus } }
      }
    )

    if (!outcome.ok) return toFailure(outcome)
    await audit(orgId, actorId, LEAD_AUDIT_EVENTS.DELETED, id, {
      from: outcome.value.status,
    })
    return ok({ data: { id }, msg: "Lead deleted" })
  }

  return {
    create,
    get,
    list,
    listOptions,
    update,
    delete: remove,
  }
}
