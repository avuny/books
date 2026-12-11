import { fail, ok, type Result } from "@avuny/utils"
import {
  PERFORMANCE_AUDIT_EVENTS,
  PerformanceErrorCode,
  type CloseReviewCycleInput,
  type CreateReviewCycleInput,
  type CreateReviewTemplateInput,
  type ReviewCycleDto,
  type ReviewCycleOffsetListQuery,
  type ReviewCycleOffsetListResponse,
  type ReviewTemplateDto,
  type ReviewTemplateOffsetListQuery,
  type ReviewTemplateOffsetListResponse,
  type UpdateReviewCycleInput,
  type UpdateReviewTemplateInput,
} from "@avuny/contracts/performance"
import {
  RoleErrorCode,
  type ActivityLogAction,
  type PermissionKey,
} from "@avuny/contracts"
import type { HrReviewCycle } from "@avuny/db"
import { PERFORMANCE_PERMISSIONS as P } from "./performance.permissions.js"
import type { ReviewCyclePatch } from "./review-cycle.repository.js"
import type { ReviewTemplatePatch } from "./review-cycle.repository.js"
import {
  toReviewCycleDto,
  toReviewTemplateDto,
} from "./performance.mapper.js"
import {
  canCloseCycle,
  canDeleteCycle,
  canMoveCycleStatus,
  isCycleClosed,
} from "./performance.rules.js"
import type { PerformanceServiceDeps } from "./performance.types.js"

type Code = PerformanceErrorCode | RoleErrorCode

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
  error: PerformanceErrorCode.HR_PERFORMANCE_MODULE_DISABLED,
  msg: "Performance is disabled for this organization",
})

const cycleNotFound = (): Failure => ({
  ok: false as const,
  error: PerformanceErrorCode.HR_REVIEW_CYCLE_NOT_FOUND,
  msg: "Review cycle not found",
})

const templateNotFound = (): Failure => ({
  ok: false as const,
  error: PerformanceErrorCode.HR_REVIEW_TEMPLATE_NOT_FOUND,
  msg: "Review template not found",
})

const toFailure = (outcome: Failure) =>
  fail({ error: outcome.error, msg: outcome.msg })

export function createReviewCycleService(deps: PerformanceServiceDeps) {
  const cycles = deps.cycles
  const templates = deps.templates
  const reviews = deps.reviews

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
    if (states["hr_performance"] !== "enabled") return moduleDisabled()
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
   * Cycles are org-level admin rows (like departments in
   * org-structure): the permission governs them and scope narrows
   * nothing. Templates nest under their cycle (D-PERF-1) and inherit
   * the same treatment.
   */
  const toDto = async (
    orgId: string,
    row: HrReviewCycle
  ): Promise<ReviewCycleDto> => {
    const reviewCount = await reviews.countByCycle(orgId, row.id)
    return toReviewCycleDto(row, reviewCount)
  }

  /* ---------------------------------------------------------------- create */

  async function create(
    actorId: string,
    orgId: string,
    input: CreateReviewCycleInput
  ): Promise<Result<ReviewCycleDto, Code>> {
    if (!(await can(actorId, P.CYCLE_CREATE, orgId)))
      return toFailure(forbidden())
    const gate = await assertModuleEnabled(orgId)
    if (!gate.ok) return toFailure(gate)

    if (input.periodEnd < input.periodStart) {
      return fail({
        error: PerformanceErrorCode.HR_REVIEW_CYCLE_INVALID_STATE,
        msg: "This review cycle cannot change in its current state",
      })
    }
    if (input.templateId) {
      const template = await templates.findByIdAnyCycle(orgId, input.templateId)
      if (!template) {
        return fail({
          error: PerformanceErrorCode.HR_REVIEW_TEMPLATE_NOT_FOUND,
          msg: "Review template not found",
        })
      }
    }

    const row = await cycles.transaction(async (tx) => {
      return cycles.insert(
        orgId,
        {
          name: input.name,
          periodStart: input.periodStart,
          periodEnd: input.periodEnd,
          status: "DRAFT",
          templateId: input.templateId ?? null,
          createdBy: actorId,
        },
        tx
      )
    })

    const dto = await toDto(orgId, row)
    await audit(
      orgId,
      actorId,
      PERFORMANCE_AUDIT_EVENTS.REVIEW_CYCLE_CREATED,
      dto.id
    )
    return ok({ data: dto, msg: "Review cycle created" })
  }

  /* ------------------------------------------------------------------- get */

  async function get(
    actorId: string,
    orgId: string,
    id: string
  ): Promise<Result<ReviewCycleDto, Code>> {
    if (!(await can(actorId, P.CYCLE_READ, orgId)))
      return toFailure(forbidden())

    const row = await cycles.findById(orgId, id)
    if (!row) return toFailure(cycleNotFound())
    return ok({ data: await toDto(orgId, row), msg: "Review cycle retrieved" })
  }

  /* ------------------------------------------------------------------ list */

  async function list(
    actorId: string,
    orgId: string,
    query: ReviewCycleOffsetListQuery
  ): Promise<Result<ReviewCycleOffsetListResponse, Code>> {
    if (!(await can(actorId, P.CYCLE_LIST, orgId)))
      return toFailure(forbidden())

    const { rows, total } = await cycles.list(orgId, {
      status: query.status,
      search: query.search || undefined,
      page: query.page,
      pageSize: query.pageSize,
    })
    const counts = await reviews.countByCycleMany(
      orgId,
      rows.map((r) => r.id)
    )
    return ok({
      data: {
        items: rows.map((r) => toReviewCycleDto(r, counts.get(r.id) ?? 0)),
        total,
        page: query.page,
        pageSize: query.pageSize,
      },
      msg: "Review cycles retrieved",
    })
  }

  /* ---------------------------------------------------------------- update */

  async function update(
    actorId: string,
    orgId: string,
    id: string,
    input: UpdateReviewCycleInput
  ): Promise<Result<ReviewCycleDto, Code>> {
    if (!(await can(actorId, P.CYCLE_UPDATE, orgId)))
      return toFailure(forbidden())
    const gate = await assertModuleEnabled(orgId)
    if (!gate.ok) return toFailure(gate)

    if (input.templateId) {
      const template = await templates.findByIdAnyCycle(orgId, input.templateId)
      if (!template) {
        return fail({
          error: PerformanceErrorCode.HR_REVIEW_TEMPLATE_NOT_FOUND,
          msg: "Review template not found",
        })
      }
    }

    const patch: ReviewCyclePatch = {}
    if (input.name !== undefined) patch.name = input.name
    if (input.periodStart !== undefined) patch.periodStart = input.periodStart
    if (input.periodEnd !== undefined) patch.periodEnd = input.periodEnd
    if (input.templateId !== undefined) patch.templateId = input.templateId

    const row = await cycles.transaction(async (tx) => {
      const existing = await cycles.findById(orgId, id, tx, { lock: true })
      if (!existing) return null
      if (isCycleClosed(existing.status)) return "closed" as const
      if (input.status !== undefined) {
        if (!canMoveCycleStatus(existing.status, input.status))
          return "bad-transition" as const
        patch.status = input.status
      }
      const periodStart = patch.periodStart ?? existing.periodStart
      const periodEnd = patch.periodEnd ?? existing.periodEnd
      if (periodEnd < periodStart) return "bad-period" as const
      return cycles.update(orgId, id, patch, tx)
    })
    if (row === null) return toFailure(cycleNotFound())
    if (row === "closed" || row === "bad-transition" || row === "bad-period") {
      return fail({
        error: PerformanceErrorCode.HR_REVIEW_CYCLE_INVALID_STATE,
        msg: "This review cycle cannot change in its current state",
      })
    }

    const dto = await toDto(orgId, row)
    await audit(
      orgId,
      actorId,
      PERFORMANCE_AUDIT_EVENTS.REVIEW_CYCLE_UPDATED,
      dto.id
    )
    return ok({ data: dto, msg: "Review cycle updated" })
  }

  /* ---------------------------------------------------------------- delete */

  async function remove(
    actorId: string,
    orgId: string,
    id: string
  ): Promise<Result<{ id: string }, Code>> {
    if (!(await can(actorId, P.CYCLE_DELETE, orgId)))
      return toFailure(forbidden())
    const gate = await assertModuleEnabled(orgId)
    if (!gate.ok) return toFailure(gate)

    const row = await cycles.transaction(async (tx) => {
      const existing = await cycles.findById(orgId, id, tx, { lock: true })
      if (!existing) return null
      if (!canDeleteCycle(existing.status)) return "bad-state" as const
      const reviewCount = await reviews.countByCycle(orgId, id, tx)
      if (reviewCount > 0) return "has-reviews" as const
      return cycles.softDelete(orgId, id, tx)
    })
    if (row === null) return toFailure(cycleNotFound())
    if (row === "bad-state") {
      return fail({
        error: PerformanceErrorCode.HR_REVIEW_CYCLE_INVALID_STATE,
        msg: "This review cycle cannot change in its current state",
      })
    }
    if (row === "has-reviews") {
      return fail({
        error: PerformanceErrorCode.HR_REVIEW_CYCLE_REFERENCED,
        msg: "This review cycle still has reviews and cannot be deleted",
      })
    }

    await audit(
      orgId,
      actorId,
      PERFORMANCE_AUDIT_EVENTS.REVIEW_CYCLE_DELETED,
      id
    )
    return ok({ data: { id }, msg: "Review cycle deleted" })
  }

  /* ----------------------------------------------------------------- close */

  async function close(
    actorId: string,
    orgId: string,
    id: string,
    _input: CloseReviewCycleInput
  ): Promise<Result<ReviewCycleDto, Code>> {
    if (!(await can(actorId, P.CYCLE_CLOSE, orgId)))
      return toFailure(forbidden())
    const gate = await assertModuleEnabled(orgId)
    if (!gate.ok) return toFailure(gate)

    const row = await cycles.transaction(async (tx) => {
      const existing = await cycles.findById(orgId, id, tx, { lock: true })
      if (!existing) return null
      if (!canCloseCycle(existing.status)) return "bad-state" as const
      // D-PERF-4: all its reviews must be CLOSED first.
      const openReviews = await reviews.countNonClosedByCycle(orgId, id, tx)
      if (openReviews > 0) return "open-reviews" as const
      return cycles.update(orgId, id, { status: "CLOSED" }, tx)
    })
    if (row === null) return toFailure(cycleNotFound())
    if (row === "bad-state" || row === "open-reviews") {
      return fail({
        error: PerformanceErrorCode.HR_REVIEW_CYCLE_INVALID_STATE,
        msg: "This review cycle cannot change in its current state",
      })
    }

    const dto = await toDto(orgId, row)
    await audit(
      orgId,
      actorId,
      PERFORMANCE_AUDIT_EVENTS.REVIEW_CYCLE_CLOSED,
      dto.id
    )
    return ok({ data: dto, msg: "Review cycle closed" })
  }

  /* ------------------------------------------------------------ templates */

  async function createTemplate(
    actorId: string,
    orgId: string,
    cycleId: string,
    input: CreateReviewTemplateInput
  ): Promise<Result<ReviewTemplateDto, Code>> {
    if (!(await can(actorId, P.CYCLE_CREATE, orgId)))
      return toFailure(forbidden())
    const gate = await assertModuleEnabled(orgId)
    if (!gate.ok) return toFailure(gate)

    const cycle = await cycles.findById(orgId, cycleId)
    if (!cycle) return toFailure(cycleNotFound())
    if (isCycleClosed(cycle.status)) {
      return fail({
        error: PerformanceErrorCode.HR_REVIEW_TEMPLATE_INVALID_STATE,
        msg: "This review template cannot change in its current state",
      })
    }

    const row = await templates.transaction(async (tx) => {
      return templates.insert(
        orgId,
        {
          cycleId,
          name: input.name,
          sections: input.sections,
          ratingScale: input.ratingScale,
          isActive: input.isActive ?? true,
          createdBy: actorId,
        },
        tx
      )
    })

    const dto = toReviewTemplateDto(row)
    // Templates have no registry resource and no audit event of their
    // own (D-PERF-1): the change is logged as a cycle update.
    await audit(
      orgId,
      actorId,
      PERFORMANCE_AUDIT_EVENTS.REVIEW_CYCLE_UPDATED,
      cycleId,
      { templateId: dto.id }
    )
    return ok({ data: dto, msg: "Review template created" })
  }

  async function getTemplate(
    actorId: string,
    orgId: string,
    cycleId: string,
    templateId: string
  ): Promise<Result<ReviewTemplateDto, Code>> {
    if (!(await can(actorId, P.CYCLE_READ, orgId)))
      return toFailure(forbidden())

    const cycle = await cycles.findById(orgId, cycleId)
    if (!cycle) return toFailure(cycleNotFound())
    const row = await templates.findById(orgId, cycleId, templateId)
    if (!row) return toFailure(templateNotFound())
    return ok({
      data: toReviewTemplateDto(row),
      msg: "Review template retrieved",
    })
  }

  async function listTemplates(
    actorId: string,
    orgId: string,
    cycleId: string,
    query: ReviewTemplateOffsetListQuery
  ): Promise<Result<ReviewTemplateOffsetListResponse, Code>> {
    if (!(await can(actorId, P.CYCLE_LIST, orgId)))
      return toFailure(forbidden())

    const cycle = await cycles.findById(orgId, cycleId)
    if (!cycle) return toFailure(cycleNotFound())
    const { rows, total } = await templates.list(orgId, cycleId, {
      search: query.search || undefined,
      page: query.page,
      pageSize: query.pageSize,
    })
    return ok({
      data: {
        items: rows.map(toReviewTemplateDto),
        total,
        page: query.page,
        pageSize: query.pageSize,
      },
      msg: "Review templates retrieved",
    })
  }

  async function updateTemplate(
    actorId: string,
    orgId: string,
    cycleId: string,
    templateId: string,
    input: UpdateReviewTemplateInput
  ): Promise<Result<ReviewTemplateDto, Code>> {
    if (!(await can(actorId, P.CYCLE_UPDATE, orgId)))
      return toFailure(forbidden())
    const gate = await assertModuleEnabled(orgId)
    if (!gate.ok) return toFailure(gate)

    const cycle = await cycles.findById(orgId, cycleId)
    if (!cycle) return toFailure(cycleNotFound())
    if (isCycleClosed(cycle.status)) {
      return fail({
        error: PerformanceErrorCode.HR_REVIEW_TEMPLATE_INVALID_STATE,
        msg: "This review template cannot change in its current state",
      })
    }

    const patch: ReviewTemplatePatch = {}
    if (input.name !== undefined) patch.name = input.name
    if (input.sections !== undefined) patch.sections = input.sections
    if (input.ratingScale !== undefined) patch.ratingScale = input.ratingScale
    if (input.isActive !== undefined) patch.isActive = input.isActive

    const row = await templates.transaction(async (tx) => {
      const existing = await templates.findById(orgId, cycleId, templateId, tx, {
        lock: true,
      })
      if (!existing) return null
      return templates.update(orgId, cycleId, templateId, patch, tx)
    })
    if (!row) return toFailure(templateNotFound())

    const dto = toReviewTemplateDto(row)
    await audit(
      orgId,
      actorId,
      PERFORMANCE_AUDIT_EVENTS.REVIEW_CYCLE_UPDATED,
      cycleId,
      { templateId: dto.id }
    )
    return ok({ data: dto, msg: "Review template updated" })
  }

  async function removeTemplate(
    actorId: string,
    orgId: string,
    cycleId: string,
    templateId: string
  ): Promise<Result<{ id: string }, Code>> {
    if (!(await can(actorId, P.CYCLE_DELETE, orgId)))
      return toFailure(forbidden())
    const gate = await assertModuleEnabled(orgId)
    if (!gate.ok) return toFailure(gate)

    const cycle = await cycles.findById(orgId, cycleId)
    if (!cycle) return toFailure(cycleNotFound())
    if (isCycleClosed(cycle.status)) {
      return fail({
        error: PerformanceErrorCode.HR_REVIEW_TEMPLATE_INVALID_STATE,
        msg: "This review template cannot change in its current state",
      })
    }

    const row = await templates.transaction(async (tx) => {
      const existing = await templates.findById(orgId, cycleId, templateId, tx, {
        lock: true,
      })
      if (!existing) return null
      // A template with reviews is history: later template edits
      // never rewrite a running review, but deleting the template a
      // review snapshotted from would orphan its provenance.
      const reviewCount = await reviews.countByTemplate(orgId, templateId, tx)
      if (reviewCount > 0) return "has-reviews" as const
      return templates.softDelete(orgId, cycleId, templateId, tx)
    })
    if (row === null) return toFailure(templateNotFound())
    if (row === "has-reviews") {
      return fail({
        error: PerformanceErrorCode.HR_REVIEW_TEMPLATE_INVALID_STATE,
        msg: "This review template cannot change in its current state",
      })
    }

    await audit(
      orgId,
      actorId,
      PERFORMANCE_AUDIT_EVENTS.REVIEW_CYCLE_UPDATED,
      cycleId,
      { templateId }
    )
    return ok({ data: { id: templateId }, msg: "Review template deleted" })
  }

  return {
    create,
    get,
    list,
    update,
    remove,
    close,
    createTemplate,
    getTemplate,
    listTemplates,
    updateTemplate,
    removeTemplate,
  }
}
