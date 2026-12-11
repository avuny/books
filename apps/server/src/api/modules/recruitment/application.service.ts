import { fail, ok, type Result } from "@avuny/utils"
import {
  RECRUITMENT_AUDIT_EVENTS,
  RecruitmentErrorCode,
  type ApplicationDto,
  type ApplicationOffsetListQuery,
  type ApplicationOffsetListResponse,
  type ApplicationStage,
  type CreateApplicationInput,
  type HireApplicationInput,
  type HireApplicationResponse,
  type MoveApplicationInput,
} from "@avuny/contracts/recruitment"
import {
  RoleErrorCode,
  type ActivityLogAction,
  type PermissionKey,
} from "@avuny/contracts"
import { RECRUITMENT_PERMISSIONS as P } from "./recruitment.permissions.js"
import type { ApplicationPatch } from "./application.repository.js"
import {
  canHireApplication,
  canMoveApplication,
  hasRejectReason,
} from "./recruitment.rules.js"
import { toApplicationDto } from "./recruitment.mapper.js"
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
  error: RecruitmentErrorCode.HR_APPLICATION_NOT_FOUND,
  msg: "Application not found",
})

const toFailure = (outcome: Failure) =>
  fail({ error: outcome.error, msg: outcome.msg })

export function createApplicationService(deps: RecruitmentServiceDeps) {
  const repo = deps.applications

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
    if (await can(actorId, P.APPLICATION_READ_ALL, orgId)) return undefined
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
    input: CreateApplicationInput
  ): Promise<Result<ApplicationDto, Code>> {
    if (!(await can(actorId, P.APPLICATION_CREATE, orgId)))
      return toFailure(forbidden())
    const gate = await assertModuleEnabled(orgId)
    if (!gate.ok) return toFailure(gate)

    // D-REC-12: consent is captured at application creation.
    // `consentGiven` must be true (422 otherwise); the service then
    // stamps the applicant's consent flag and timestamp in the same
    // transaction as the application insert.
    const applicant = await deps.applicants.findById(orgId, input.applicantId)
    if (!applicant) {
      return fail({
        error: RecruitmentErrorCode.HR_APPLICATION_APPLICANT_NOT_FOUND,
        msg: "Applicant not found",
      })
    }
    if (applicant.status === "WITHDRAWN") {
      return fail({
        error: RecruitmentErrorCode.HR_APPLICANT_WITHDRAWN,
        msg: "Applicant consent was withdrawn",
      })
    }
    if (!input.consentGiven) {
      return fail({
        error: RecruitmentErrorCode.HR_APPLICANT_CONSENT_REQUIRED,
        msg: "Applicant consent is required to create an application",
      })
    }

    const opening = await deps.jobOpenings.findById(orgId, input.openingId)
    if (!opening) {
      return fail({
        error: RecruitmentErrorCode.HR_APPLICATION_OPENING_NOT_FOUND,
        msg: "Job opening not found",
      })
    }

    // D-REC-20: a second ACTIVE application for the same applicant +
    // opening is refused with 409.
    const existing = await repo.findActiveByApplicantAndOpening(
      orgId,
      input.applicantId,
      input.openingId
    )
    if (existing) {
      return fail({
        error: RecruitmentErrorCode.HR_APPLICATION_DUPLICATE,
        msg: "An active application already exists for this applicant and opening",
      })
    }

    const row = await repo.transaction(async (tx) => {
      const created = await repo.insert(
        orgId,
        {
          applicantId: input.applicantId,
          openingId: input.openingId,
          stage: "APPLIED",
          rejectionReason: null,
          employeeId: null,
          createdBy: actorId,
        },
        tx
      )
      // D-REC-12: stamp the applicant's consent flag and timestamp
      // in the same transaction as the application insert.
      await deps.applicants.setConsent(orgId, input.applicantId, tx)
      return created
    })

    const dto = toApplicationDto(row)
    await audit(orgId, actorId, RECRUITMENT_AUDIT_EVENTS.APPLICATION_CREATED, dto.id)
    return ok({ data: dto, msg: "Application created" })
  }

  /* ------------------------------------------------------------------- get */

  async function get(
    actorId: string,
    orgId: string,
    id: string
  ): Promise<Result<ApplicationDto, Code>> {
    if (!(await can(actorId, P.APPLICATION_READ, orgId)))
      return toFailure(forbidden())

    const row = await repo.findById(orgId, id)
    if (!row) return toFailure(notFound())
    if (!(await inScope(actorId, orgId, row.createdBy)))
      return toFailure(notFound())
    return ok({ data: toApplicationDto(row), msg: "Application retrieved" })
  }

  /* ------------------------------------------------------------------ list */

  async function list(
    actorId: string,
    orgId: string,
    query: ApplicationOffsetListQuery
  ): Promise<Result<ApplicationOffsetListResponse, Code>> {
    if (!(await can(actorId, P.APPLICATION_LIST, orgId)))
      return toFailure(forbidden())

    const createdBy = await scopeFilter(actorId, orgId)
    const { rows, total } = await repo.list(orgId, {
      stage: query.stage,
      openingId: query.openingId,
      applicantId: query.applicantId,
      createdBy,
      page: query.page,
      pageSize: query.pageSize,
    })
    return ok({
      data: {
        items: rows.map(toApplicationDto),
        total,
        page: query.page,
        pageSize: query.pageSize,
      },
      msg: "Applications retrieved",
    })
  }

  /* ------------------------------------------------------------------ move */

  async function move(
    actorId: string,
    orgId: string,
    id: string,
    input: MoveApplicationInput
  ): Promise<Result<ApplicationDto, Code>> {
    if (!(await can(actorId, P.APPLICATION_UPDATE, orgId)))
      return toFailure(forbidden())
    const gate = await assertModuleEnabled(orgId)
    if (!gate.ok) return toFailure(gate)

    // REJECTED needs a non-empty reason (SPEC §3).
    if (input.stage === "REJECTED" && !hasRejectReason(input)) {
      return fail({
        error: RecruitmentErrorCode.HR_APPLICATION_REJECTION_REASON_REQUIRED,
        msg: "A rejection reason is required",
      })
    }

    const row = await repo.transaction(async (tx) => {
      const existing = await repo.findById(orgId, id, tx, { lock: true })
      if (!existing) return null
      if (!canMoveApplication(existing.stage as ApplicationStage, input.stage))
        return "invalid" as const
      const patch: ApplicationPatch = { stage: input.stage }
      if (input.stage === "REJECTED") {
        patch.rejectionReason = input.reason ?? null
      }
      return repo.update(orgId, id, patch, tx)
    })
    if (row === null) return toFailure(notFound())
    if (row === "invalid") {
      return fail({
        error: RecruitmentErrorCode.HR_APPLICATION_INVALID_STAGE,
        msg: "Application cannot move to this stage",
      })
    }

    const dto = toApplicationDto(row)
    await audit(orgId, actorId, RECRUITMENT_AUDIT_EVENTS.APPLICATION_UPDATED, dto.id, {
      to: input.stage,
    })
    return ok({ data: dto, msg: "Application moved" })
  }

  /* ------------------------------------------------------------------ hire */

  async function hire(
    actorId: string,
    orgId: string,
    id: string,
    input: HireApplicationInput
  ): Promise<Result<HireApplicationResponse, Code>> {
    if (!(await can(actorId, P.APPLICATION_HIRE, orgId)))
      return toFailure(forbidden())
    const gate = await assertModuleEnabled(orgId)
    if (!gate.ok) return toFailure(gate)

    // D-REC-8: hire creates a DRAFT employee exactly once, idempotent
    // by application id, through the employee service (lead convert
    // precedent: employee first, then the application is marked HIRED
    // with employee_id stored). A second hire of an already-HIRED
    // application returns the existing row (AC3). The employee service
    // runs its own transaction and checks `create:hr-employee` itself,
    // so the actor needs both `update:hr-application` and
    // `create:hr-employee`. Known limitation, same shape as lead
    // convert's orphan party: if the employee is created but the
    // application update then fails, the DRAFT employee is left
    // visible in the employee list for manual cleanup, and a retry
    // creates another one. The re-check under lock below bounds the
    // concurrent double-hire case.
    const existing = await repo.findById(orgId, id)
    if (!existing) return toFailure(notFound())
    if (existing.stage === "HIRED") {
      return ok({
        data: {
          application: toApplicationDto(existing),
          employeeId: existing.employeeId ?? "",
        },
        msg: "Application already hired",
      })
    }
    if (!canHireApplication(existing.stage as ApplicationStage)) {
      return fail({
        error: RecruitmentErrorCode.HR_APPLICATION_INVALID_STAGE,
        msg: "Application cannot be hired from this stage",
      })
    }

    // Recovery path: a previous hire created the employee but the
    // application update never landed (employeeId set, stage not
    // HIRED). Reuse the linked employee instead of creating another.
    let employeeId = existing.employeeId
    if (!employeeId) {
      const created = await deps.employee.createDraftEmployee(actorId, orgId, {
        firstNameEn: input.firstNameEn,
        lastNameEn: input.lastNameEn,
        firstNameAr: input.firstNameAr,
        lastNameAr: input.lastNameAr,
        hireDate: input.hireDate,
        departmentId: input.departmentId ?? undefined,
        branchId: input.branchId ?? undefined,
        managerId: input.managerId ?? undefined,
        userId: input.userId ?? undefined,
      })
      if (!created.ok) {
        return fail({
          error: RecruitmentErrorCode.HR_APPLICATION_HIRE_FAILED,
          msg: "Employee could not be created",
        })
      }
      employeeId = created.employeeId
    }

    const updated = await repo.transaction(async (tx) => {
      const current = await repo.findById(orgId, id, tx, { lock: true })
      if (!current) return null
      // A concurrent hire won the lock first: return its row; the
      // employee created above is an orphan DRAFT (see note above).
      if (current.stage === "HIRED") return current
      if (!canHireApplication(current.stage as ApplicationStage)) return "invalid" as const
      return repo.update(orgId, id, { stage: "HIRED", employeeId }, tx)
    })
    if (updated === null) return toFailure(notFound())
    if (updated === "invalid") {
      return fail({
        error: RecruitmentErrorCode.HR_APPLICATION_INVALID_STAGE,
        msg: "Application cannot be hired from this stage",
      })
    }

    const dto = toApplicationDto(updated)
    await audit(orgId, actorId, RECRUITMENT_AUDIT_EVENTS.APPLICATION_HIRED, dto.id, {
      employeeId: dto.employeeId,
    })
    return ok({
      data: { application: dto, employeeId: dto.employeeId ?? "" },
      msg: "Application hired",
    })
  }

  /* ---------------------------------------------------------------- delete */

  async function remove(
    actorId: string,
    orgId: string,
    id: string
  ): Promise<Result<{ id: string }, Code>> {
    if (!(await can(actorId, P.APPLICATION_DELETE, orgId)))
      return toFailure(forbidden())
    const gate = await assertModuleEnabled(orgId)
    if (!gate.ok) return toFailure(gate)

    const row = await repo.transaction(async (tx) => {
      const existing = await repo.findById(orgId, id, tx, { lock: true })
      if (!existing) return null
      if (existing.stage === "HIRED") return "hired" as const
      const interviews = await repo.countInterviews(orgId, id, tx)
      const offers = await repo.countOffers(orgId, id, tx)
      if (interviews > 0 || offers > 0) return "has-dependents" as const
      return repo.softDelete(orgId, id, tx)
    })
    if (row === null) return toFailure(notFound())
    if (row === "hired") {
      return fail({
        error: RecruitmentErrorCode.HR_APPLICATION_ALREADY_HIRED,
        msg: "A hired application cannot be deleted",
      })
    }
    if (row === "has-dependents") {
      // No dedicated "has dependents" code exists in the committed
      // error table; the generic invalid-stage code carries the
      // refusal (recorded for Bot-001 in the build notes).
      return fail({
        error: RecruitmentErrorCode.HR_APPLICATION_INVALID_STAGE,
        msg: "Application has interviews or offers and cannot be deleted",
      })
    }

    await audit(orgId, actorId, RECRUITMENT_AUDIT_EVENTS.APPLICATION_DELETED, id)
    return ok({ data: { id }, msg: "Application deleted" })
  }

  return { create, get, list, move, hire, remove }
}
