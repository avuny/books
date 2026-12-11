import { fail, ok, type Result } from "@avuny/utils"
import {
  RECRUITMENT_AUDIT_EVENTS,
  RecruitmentErrorCode,
  type ApplicationOffsetListQuery,
  type ApplicationOffsetListResponse,
  type CreateJobOpeningInput,
  type JobOpeningDto,
  type JobOpeningOffsetListQuery,
  type JobOpeningOffsetListResponse,
  type JobOpeningStatus,
  type UpdateJobOpeningInput,
} from "@avuny/contracts/recruitment"
import {
  RoleErrorCode,
  type ActivityLogAction,
  type PermissionKey,
} from "@avuny/contracts"
import { RECRUITMENT_PERMISSIONS as P } from "./recruitment.permissions.js"
import type { JobOpeningPatch } from "./opening.repository.js"
import {
  canCloseOpening,
  canFillOpening,
  canHoldOpening,
  canOpenOpening,
  patchHasStatus,
} from "./recruitment.rules.js"
import { toApplicationListItemDto, toJobOpeningDto } from "./recruitment.mapper.js"
import type { RecruitmentServiceDeps } from "./recruitment.types.js"

type Code = RecruitmentErrorCode | RoleErrorCode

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
  error: RecruitmentErrorCode.HR_RECRUITMENT_MODULE_DISABLED,
  msg: "Recruitment is disabled for this organization",
})

const notFound = (): Failure => ({
  ok: false as const,
  error: RecruitmentErrorCode.HR_JOB_OPENING_NOT_FOUND,
  msg: "Job opening not found",
})

const toFailure = (outcome: Failure) =>
  fail({ error: outcome.error, msg: outcome.msg })

export function createJobOpeningService(deps: RecruitmentServiceDeps) {
  const repo = deps.jobOpenings

  const can = (actorId: string, action: PermissionKey, orgId: string) =>
    deps.permissions.check({ userId: actorId }, action, {
      resourceId: orgId,
      orgId,
    })

  /**
   * Service-level module gate (lead precedent, LP0: no requireModule
   * helper exists). Permission is checked BEFORE the gate. Reads are
   * not gated — only writes.
   */
  const assertModuleEnabled = async (
    orgId: string
  ): Promise<Outcome<true>> => {
    const states = await deps.modules.getModuleStates(orgId)
    if (states["hr_recruitment"] !== "enabled") return moduleDisabled()
    return { ok: true as const, value: true as const }
  }

  const audit = (
    orgId: string,
    actorId: string,
    action: ActivityLogAction,
    resourceId: string,
    metadata?: Record<string, unknown>
  ) => deps.activityLog.log({ orgId, actorId, action, resourceId, metadata })

  /**
   * Scope filter for list/get (D-EMP-8 pattern). `read_all` bypasses.
   * "all" needs no filter; "own"/"direct-reports" restrict to the
   * resolved user ids. The live resolver (#464) reads `hr_scope`
   * grants; no scope grant resolves to "own".
   */
  const scopeFilter = async (
    actorId: string,
    orgId: string
  ): Promise<string[] | undefined> => {
    if (await can(actorId, P.JOB_OPENING_READ_ALL, orgId)) return undefined
    const resolved = await deps.scope?.resolve(actorId, orgId)
    if (!resolved || resolved.scope === "all") return undefined
    return resolved.userIds
  }

  const inScope = async (
    actorId: string,
    orgId: string,
    createdBy: string
  ): Promise<boolean> => {
    const filter = await scopeFilter(actorId, orgId)
    if (!filter) return true
    return filter.includes(createdBy)
  }

  /* ---------------------------------------------------------------- create */

  async function create(
    actorId: string,
    orgId: string,
    input: CreateJobOpeningInput
  ): Promise<Result<JobOpeningDto, Code>> {
    if (!(await can(actorId, P.JOB_OPENING_CREATE, orgId)))
      return toFailure(forbidden())
    const gate = await assertModuleEnabled(orgId)
    if (!gate.ok) return toFailure(gate)

    // D-REC-1: position is a soft reference, but a new opening must
    // point at a position that exists in this organization.
    const position = await deps.position.findPosition(orgId, input.positionId)
    if (!position) {
      return fail({
        error: RecruitmentErrorCode.HR_JOB_OPENING_POSITION_NOT_FOUND,
        msg: "Position not found",
      })
    }

    const row = await repo.transaction(async (tx) => {
      return repo.insert(
        orgId,
        {
          positionId: input.positionId,
          // Initial status is always DRAFT, set by the service.
          status: "DRAFT",
          headcount: input.headcount ?? null,
          descriptionEn: input.descriptionEn ?? null,
          descriptionAr: input.descriptionAr ?? null,
          createdBy: actorId,
        },
        tx
      )
    })

    const dto = toJobOpeningDto(row, 0)
    await audit(orgId, actorId, RECRUITMENT_AUDIT_EVENTS.JOB_OPENING_CREATED, dto.id)
    return ok({ data: dto, msg: "Job opening created" })
  }

  /* ------------------------------------------------------------------- get */

  async function get(
    actorId: string,
    orgId: string,
    id: string
  ): Promise<Result<JobOpeningDto, Code>> {
    if (!(await can(actorId, P.JOB_OPENING_READ, orgId)))
      return toFailure(forbidden())

    const row = await repo.findById(orgId, id)
    if (!row) return toFailure(notFound())
    if (!(await inScope(actorId, orgId, row.createdBy)))
      return toFailure(notFound())
    const hiredCount = await repo.countHired(orgId, id)
    return ok({ data: toJobOpeningDto(row, hiredCount), msg: "Job opening retrieved" })
  }

  /* ------------------------------------------------------------------ list */

  async function list(
    actorId: string,
    orgId: string,
    query: JobOpeningOffsetListQuery
  ): Promise<Result<JobOpeningOffsetListResponse, Code>> {
    if (!(await can(actorId, P.JOB_OPENING_LIST, orgId)))
      return toFailure(forbidden())

    const createdBy = await scopeFilter(actorId, orgId)
    const { rows, total } = await repo.list(orgId, {
      status: query.status,
      positionId: query.positionId,
      search: query.search || undefined,
      createdBy,
      page: query.page,
      pageSize: query.pageSize,
    })
    const hiredCounts = await repo.countHiredMany(
      orgId,
      rows.map((r) => r.id)
    )
    return ok({
      data: {
        items: rows.map((r) => toJobOpeningDto(r, hiredCounts.get(r.id) ?? 0)),
        total,
        page: query.page,
        pageSize: query.pageSize,
      },
      msg: "Job openings retrieved",
    })
  }

  /* ---------------------------------------------------------------- update */

  async function update(
    actorId: string,
    orgId: string,
    id: string,
    input: UpdateJobOpeningInput,
    rawBody?: unknown
  ): Promise<Result<JobOpeningDto, Code>> {
    if (!(await can(actorId, P.JOB_OPENING_UPDATE, orgId)))
      return toFailure(forbidden())
    const gate = await assertModuleEnabled(orgId)
    if (!gate.ok) return toFailure(gate)

    // Status changes only through the lifecycle endpoints (D-REC-18).
    // UpdateJobOpeningSchema carries no status field, so the raw body
    // is the only place a status key can appear; the update route's
    // pre-validation guard answers 409 before the schema refine 422s,
    // and this check is the authoritative one for direct callers.
    if (rawBody !== undefined && patchHasStatus(rawBody)) {
      return fail({
        error: RecruitmentErrorCode.HR_JOB_OPENING_INVALID_STATE,
        msg: "Job opening status can only change through open, hold, fill or close",
      })
    }
    const patch: JobOpeningPatch = {}
    if (input.positionId !== undefined) {
      const position = await deps.position.findPosition(orgId, input.positionId)
      if (!position) {
        return fail({
          error: RecruitmentErrorCode.HR_JOB_OPENING_POSITION_NOT_FOUND,
          msg: "Position not found",
        })
      }
      patch.positionId = input.positionId
    }
    if (input.headcount !== undefined) patch.headcount = input.headcount
    if (input.descriptionEn !== undefined)
      patch.descriptionEn = input.descriptionEn
    if (input.descriptionAr !== undefined)
      patch.descriptionAr = input.descriptionAr

    const row = await repo.transaction(async (tx) => {
      const existing = await repo.findById(orgId, id, tx, { lock: true })
      if (!existing) return null
      return repo.update(orgId, id, patch, tx)
    })
    if (!row) return toFailure(notFound())

    const hiredCount = await repo.countHired(orgId, id)
    const dto = toJobOpeningDto(row, hiredCount)
    await audit(orgId, actorId, RECRUITMENT_AUDIT_EVENTS.JOB_OPENING_UPDATED, dto.id)
    return ok({ data: dto, msg: "Job opening updated" })
  }

  /* -------------------------------------------------------------- lifecycle */

  async function lifecycle(
    actorId: string,
    orgId: string,
    id: string,
    target: "OPEN" | "ON_HOLD" | "FILLED" | "CLOSED",
    allowed: (status: string) => boolean,
    event: ActivityLogAction
  ): Promise<Result<JobOpeningDto, Code>> {
    if (!(await can(actorId, P.JOB_OPENING_UPDATE, orgId)))
      return toFailure(forbidden())
    const gate = await assertModuleEnabled(orgId)
    if (!gate.ok) return toFailure(gate)

    const row = await repo.transaction(async (tx) => {
      const existing = await repo.findById(orgId, id, tx, { lock: true })
      if (!existing) return null
      if (!allowed(existing.status)) return "invalid" as const
      return repo.update(orgId, id, { status: target }, tx)
    })
    if (row === null) return toFailure(notFound())
    if (row === "invalid") {
      return fail({
        error: RecruitmentErrorCode.HR_JOB_OPENING_INVALID_STATE,
        msg: "Job opening cannot move to this status",
      })
    }

    const hiredCount = await repo.countHired(orgId, id)
    const dto = toJobOpeningDto(row, hiredCount)
    await audit(orgId, actorId, event, dto.id, { to: target })
    return ok({ data: dto, msg: "Job opening updated" })
  }

  const open = (actorId: string, orgId: string, id: string) =>
    lifecycle(
      actorId,
      orgId,
      id,
      "OPEN",
      (s) => canOpenOpening(s as JobOpeningStatus),
      RECRUITMENT_AUDIT_EVENTS.JOB_OPENING_OPENED
    )

  const hold = (actorId: string, orgId: string, id: string) =>
    lifecycle(
      actorId,
      orgId,
      id,
      "ON_HOLD",
      (s) => canHoldOpening(s as JobOpeningStatus),
      RECRUITMENT_AUDIT_EVENTS.JOB_OPENING_HELD
    )

  const fill = (actorId: string, orgId: string, id: string) =>
    lifecycle(
      actorId,
      orgId,
      id,
      "FILLED",
      (s) => canFillOpening(s as JobOpeningStatus),
      RECRUITMENT_AUDIT_EVENTS.JOB_OPENING_FILLED
    )

  const close = (actorId: string, orgId: string, id: string) =>
    lifecycle(
      actorId,
      orgId,
      id,
      "CLOSED",
      (s) => canCloseOpening(s as JobOpeningStatus),
      RECRUITMENT_AUDIT_EVENTS.JOB_OPENING_CLOSED
    )

  /* ---------------------------------------------------------------- delete */

  async function remove(
    actorId: string,
    orgId: string,
    id: string
  ): Promise<Result<{ id: string }, Code>> {
    if (!(await can(actorId, P.JOB_OPENING_DELETE, orgId)))
      return toFailure(forbidden())
    const gate = await assertModuleEnabled(orgId)
    if (!gate.ok) return toFailure(gate)

    const row = await repo.transaction(async (tx) => {
      const existing = await repo.findById(orgId, id, tx, { lock: true })
      if (!existing) return null
      const applications = await repo.countApplications(orgId, id, tx)
      if (applications > 0) return "has-applications" as const
      return repo.softDelete(orgId, id, tx)
    })
    if (row === null) return toFailure(notFound())
    if (row === "has-applications") {
      return fail({
        error: RecruitmentErrorCode.HR_JOB_OPENING_REFERENCED,
        msg: "Job opening has applications and cannot be deleted",
      })
    }

    await audit(orgId, actorId, RECRUITMENT_AUDIT_EVENTS.JOB_OPENING_DELETED, id)
    return ok({ data: { id }, msg: "Job opening deleted" })
  }

  /* ------------------------------------------------- list opening's applications */

  async function listApplications(
    actorId: string,
    orgId: string,
    openingId: string,
    query: ApplicationOffsetListQuery
  ): Promise<Result<ApplicationOffsetListResponse, Code>> {
    if (!(await can(actorId, P.APPLICATION_LIST, orgId)))
      return toFailure(forbidden())

    const opening = await repo.findById(orgId, openingId)
    if (!opening) return toFailure(notFound())
    if (!(await inScope(actorId, orgId, opening.createdBy)))
      return toFailure(notFound())

    const { rows, total } = await deps.applications.list(orgId, {
      openingId,
      page: query.page,
      pageSize: query.pageSize,
    })
    return ok({
      data: {
        items: rows.map(toApplicationListItemDto),
        total,
        page: query.page,
        pageSize: query.pageSize,
      },
      msg: "Applications retrieved",
    })
  }

  return { create, get, list, update, open, hold, fill, close, remove, listApplications }
}
