import { fail, ok, type Result } from "@avuny/utils"
import {
  RECRUITMENT_AUDIT_EVENTS,
  RecruitmentErrorCode,
  type CreateInterviewInput,
  type InterviewDto,
  type InterviewFeedbackDto,
  type InterviewFeedbackListResponse,
  type SubmitInterviewFeedbackInput,
  type InterviewOffsetListQuery,
  type InterviewOffsetListResponse,
  type UpdateInterviewInput,
} from "@avuny/contracts/recruitment"
import {
  RoleErrorCode,
  type ActivityLogAction,
  type PermissionKey,
} from "@avuny/contracts"
import { RECRUITMENT_PERMISSIONS as P } from "./recruitment.permissions.js"
import type { InterviewPatch } from "./interview.repository.js"
import {
  toInterviewDto,
  toInterviewFeedbackDto,
} from "./recruitment.mapper.js"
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

const interviewNotFound = (): Failure => ({
  ok: false as const,
  error: RecruitmentErrorCode.HR_INTERVIEW_NOT_FOUND,
  msg: "Interview not found",
})

const toFailure = (outcome: Failure) =>
  fail({ error: outcome.error, msg: outcome.msg })

export function createInterviewService(deps: RecruitmentServiceDeps) {
  const repo = deps.interviews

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
   * The live resolver (#464) reads `hr_scope` grants; no scope
     * grant resolves to "own" (created-by the actor only).
   */
  const scopeFilter = async (
    actorId: string,
    orgId: string
  ): Promise<string[] | undefined> => {
    if (await can(actorId, P.INTERVIEW_READ_ALL, orgId)) return undefined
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

  /**
   * Feedback visibility (D-REC-5): feedback is visible only to a
   * listed interviewer of the interview, or to an actor holding the
   * interview read_all grant. Never in list DTOs.
   */
  const canReadFeedback = async (
    actorId: string,
    orgId: string,
    interviewerIds: string[]
  ): Promise<boolean> => {
    if (await can(actorId, P.INTERVIEW_READ_ALL, orgId)) return true
    return interviewerIds.includes(actorId)
  }

  /* ---------------------------------------------------------------- create */

  async function create(
    actorId: string,
    orgId: string,
    applicationId: string,
    input: CreateInterviewInput
  ): Promise<Result<InterviewDto, Code>> {
    if (!(await can(actorId, P.INTERVIEW_CREATE, orgId)))
      return toFailure(forbidden())
    const gate = await assertModuleEnabled(orgId)
    if (!gate.ok) return toFailure(gate)

    const application = await deps.applications.findById(orgId, applicationId)
    if (!application) {
      return fail({
        error: RecruitmentErrorCode.HR_APPLICATION_NOT_FOUND,
        msg: "Application not found",
      })
    }

    const row = await repo.transaction(async (tx) => {
      return repo.insert(
        orgId,
        {
          applicationId,
          scheduledAt: new Date(input.scheduledAt),
          interviewers: input.interviewerIds,
          createdBy: actorId,
        },
        tx
      )
    })

    const dto = toInterviewDto(row)
    await audit(orgId, actorId, RECRUITMENT_AUDIT_EVENTS.INTERVIEW_CREATED, dto.id)
    return ok({ data: dto, msg: "Interview created" })
  }

  /* ------------------------------------------------------------------- get */

  async function get(
    actorId: string,
    orgId: string,
    id: string
  ): Promise<Result<InterviewDto, Code>> {
    if (!(await can(actorId, P.INTERVIEW_READ, orgId)))
      return toFailure(forbidden())

    const row = await repo.findById(orgId, id)
    if (!row) return toFailure(interviewNotFound())
    if (!(await inScope(actorId, orgId, row.createdBy)))
      return toFailure(interviewNotFound())
    return ok({ data: toInterviewDto(row), msg: "Interview retrieved" })
  }

  /* ------------------------------------------------------------------ list */

  async function list(
    actorId: string,
    orgId: string,
    applicationId: string,
    query: InterviewOffsetListQuery
  ): Promise<Result<InterviewOffsetListResponse, Code>> {
    if (!(await can(actorId, P.INTERVIEW_LIST, orgId)))
      return toFailure(forbidden())

    const application = await deps.applications.findById(orgId, applicationId)
    if (!application) {
      return fail({
        error: RecruitmentErrorCode.HR_APPLICATION_NOT_FOUND,
        msg: "Application not found",
      })
    }

    const createdBy = await scopeFilter(actorId, orgId)
    const { rows, total } = await repo.list(orgId, {
      applicationId,
      createdBy,
      page: query.page,
      pageSize: query.pageSize,
    })
    return ok({
      data: {
        items: rows.map(toInterviewDto),
        total,
        page: query.page,
        pageSize: query.pageSize,
      },
      msg: "Interviews retrieved",
    })
  }

  /* ---------------------------------------------------------------- update */

  async function update(
    actorId: string,
    orgId: string,
    id: string,
    input: UpdateInterviewInput
  ): Promise<Result<InterviewDto, Code>> {
    if (!(await can(actorId, P.INTERVIEW_UPDATE, orgId)))
      return toFailure(forbidden())
    const gate = await assertModuleEnabled(orgId)
    if (!gate.ok) return toFailure(gate)

    const patch: InterviewPatch = {}
    if (input.scheduledAt !== undefined)
      patch.scheduledAt = new Date(input.scheduledAt)
    if (input.interviewerIds !== undefined)
      patch.interviewers = input.interviewerIds

    const row = await repo.transaction(async (tx) => {
      const existing = await repo.findById(orgId, id, tx, { lock: true })
      if (!existing) return null
      return repo.update(orgId, id, patch, tx)
    })
    if (!row) return toFailure(interviewNotFound())

    const dto = toInterviewDto(row)
    await audit(orgId, actorId, RECRUITMENT_AUDIT_EVENTS.INTERVIEW_UPDATED, dto.id)
    return ok({ data: dto, msg: "Interview updated" })
  }

  /* ---------------------------------------------------------------- delete */

  async function remove(
    actorId: string,
    orgId: string,
    id: string
  ): Promise<Result<{ id: string }, Code>> {
    if (!(await can(actorId, P.INTERVIEW_DELETE, orgId)))
      return toFailure(forbidden())
    const gate = await assertModuleEnabled(orgId)
    if (!gate.ok) return toFailure(gate)

    const row = await repo.transaction(async (tx) => {
      const existing = await repo.findById(orgId, id, tx, { lock: true })
      if (!existing) return null
      const feedback = await repo.countFeedback(orgId, id, tx)
      if (feedback > 0) return "has-feedback" as const
      return repo.softDelete(orgId, id, tx)
    })
    if (row === null) return toFailure(interviewNotFound())
    if (row === "has-feedback") {
      return fail({
        error: RecruitmentErrorCode.HR_INTERVIEW_REFERENCED,
        msg: "Interview has feedback and cannot be deleted",
      })
    }

    await audit(orgId, actorId, RECRUITMENT_AUDIT_EVENTS.INTERVIEW_DELETED, id)
    return ok({ data: { id }, msg: "Interview deleted" })
  }

  /* -------------------------------------------------------- submit feedback */

  async function submitFeedback(
    actorId: string,
    orgId: string,
    interviewId: string,
    input: SubmitInterviewFeedbackInput
  ): Promise<Result<InterviewFeedbackDto, Code>> {
    if (!(await can(actorId, P.INTERVIEW_FEEDBACK_CREATE, orgId)))
      return toFailure(forbidden())
    const gate = await assertModuleEnabled(orgId)
    if (!gate.ok) return toFailure(gate)

    // D-REC-22: only a listed interviewer may submit feedback, and
    // only once per interview (append-only history, no update).
    const row = await repo.transaction(async (tx) => {
      const interview = await repo.findById(orgId, interviewId, tx, {
        lock: true,
      })
      if (!interview) return null
      if (!interview.interviewers.includes(actorId))
        return "not-interviewer" as const
      const existing = await repo.findFeedbackByInterviewer(
        orgId,
        interviewId,
        actorId,
        tx
      )
      if (existing) return "duplicate" as const
      return repo.insertFeedback(
        orgId,
        {
          interviewId,
          interviewerId: actorId,
          score: input.score ?? null,
          notes: input.notes ?? null,
        },
        tx
      )
    })
    if (row === null) return toFailure(interviewNotFound())
    if (row === "not-interviewer") {
      return fail({
        error: RecruitmentErrorCode.HR_INTERVIEW_FEEDBACK_NOT_INTERVIEWER,
        msg: "Only a listed interviewer can submit feedback",
      })
    }
    if (row === "duplicate") {
      return fail({
        error: RecruitmentErrorCode.HR_INTERVIEW_FEEDBACK_ALREADY_GIVEN,
        msg: "Feedback was already submitted for this interview",
      })
    }

    const dto = toInterviewFeedbackDto(row)
    await audit(
      orgId,
      actorId,
      RECRUITMENT_AUDIT_EVENTS.INTERVIEW_FEEDBACK_CREATED,
      dto.id
    )
    return ok({ data: dto, msg: "Interview feedback submitted" })
  }

  /* ---------------------------------------------------------- list feedback */

  async function listFeedback(
    actorId: string,
    orgId: string,
    interviewId: string
  ): Promise<Result<InterviewFeedbackListResponse, Code>> {
    if (!(await can(actorId, P.INTERVIEW_FEEDBACK_LIST, orgId)))
      return toFailure(forbidden())

    const interview = await repo.findById(orgId, interviewId)
    if (!interview) return toFailure(interviewNotFound())
    // D-REC-5: feedback is visible only to a listed interviewer or
    // to an actor holding the interview read_all grant. A non-
    // interviewer without the grant sees an empty list, not a 403 —
    // the interview itself is visible, its feedback is not.
    if (!(await canReadFeedback(actorId, orgId, interview.interviewers))) {
      return ok({ data: { items: [] }, msg: "Interview feedback retrieved" })
    }
    const rows = await repo.listFeedback(orgId, interviewId)
    return ok({
      data: { items: rows.map(toInterviewFeedbackDto) },
      msg: "Interview feedback retrieved",
    })
  }

  return { create, get, list, update, remove, submitFeedback, listFeedback }
}
