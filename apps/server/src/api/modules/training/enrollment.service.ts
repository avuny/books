import { fail, ok, type Result } from "@avuny/utils"
import {
  TRAINING_AUDIT_EVENTS,
  TrainingErrorCode,
  type CreateEnrollmentInput,
  type EnrollmentDto,
  type EnrollmentOffsetListQuery,
  type EnrollmentOffsetListResponse,
  type UpdateEnrollmentInput,
} from "@avuny/contracts/training"
import {
  RoleErrorCode,
  type ActivityLogAction,
  type PermissionKey,
} from "@avuny/contracts"
import { TRAINING_PERMISSIONS as P } from "./training.permissions.js"
import type { EnrollmentPatch } from "./enrollment.repository.js"
import { toEnrollmentDto } from "./training.mapper.js"
import {
  canDeleteEnrollment,
  canMoveEnrollmentStatus,
  employeeCanEnroll,
  isSeatConsuming,
  sessionAcceptsEnrollments,
  sessionHasFreeSeat,
} from "./training.rules.js"
import type { TrainingServiceDeps } from "./training.types.js"

type Code = TrainingErrorCode | RoleErrorCode

type Failure = { ok: false; error: Code; msg: string }

type Outcome<T> = { ok: true; value: T } | Failure

const forbidden = (): Failure => ({
  ok: false as const,
  error: RoleErrorCode.ROLE_PERMISSION_DENIED,
  msg: "You do not have permission to perform this action",
})

const moduleDisabled = (): Failure => ({
  ok: false as const,
  error: TrainingErrorCode.HR_TRAINING_MODULE_DISABLED,
  msg: "Training is disabled for this organization",
})

const enrollmentNotFound = (): Failure => ({
  ok: false as const,
  error: TrainingErrorCode.HR_ENROLLMENT_NOT_FOUND,
  msg: "Enrollment not found",
})

const invalidState = (): Failure => ({
  ok: false as const,
  error: TrainingErrorCode.HR_ENROLLMENT_INVALID_STATE,
  msg: "This enrollment cannot change in its current state",
})

const sessionFull = (): Failure => ({
  ok: false as const,
  error: TrainingErrorCode.HR_TRAINING_SESSION_FULL,
  msg: "This session is full",
})

const toFailure = (outcome: Failure) =>
  fail({ error: outcome.error, msg: outcome.msg })

/** Resolved scope for employee-owned rows (D-TRN-8). */
type EmployeeScopeFilter =
  | { kind: "all" }
  | { kind: "employee"; employeeIds: string[] }
  | { kind: "none" }

/**
 * Enrollment service (HR 11, #475, D-TRN-4, D-TRN-5). Enrollments
 * are employee-owned: own / direct-reports / all scope via the
 * resolver port (live `hr_scope` grants, #464). Permission
 * first, then the module gate on writes; reads stay open while the
 * module is off (D-TRN-12). Capacity (AC1): create runs in a DB
 * transaction that row-locks the session (`for no key update`),
 * counts seat-consuming enrollments (ENROLLED + ATTENDED), refuses
 * HR_TRAINING_SESSION_FULL at capacity, then inserts — concurrent
 * creates serialise on the session row, so capacity is never
 * exceeded. No waitlist, approval flow, or self-enrolment in v1.
 */
export function createEnrollmentService(deps: TrainingServiceDeps) {
  const enrollments = deps.enrollments
  const sessions = deps.sessions
  const courses = deps.courses

  const can = (actorId: string, action: PermissionKey, orgId: string) =>
    deps.permissions.check({ userId: actorId }, action, {
      resourceId: orgId,
      orgId,
    })

  const assertModuleEnabled = async (
    orgId: string
  ): Promise<Outcome<true>> => {
    const states = await deps.modules.getModuleStates(orgId)
    if (states["hr_training"] !== "enabled") return moduleDisabled()
    return { ok: true as const, value: true as const }
  }

  const audit = (
    orgId: string,
    actorId: string,
    action: ActivityLogAction,
    resourceId: string,
    metadata?: Record<string, unknown>
  ) => deps.activityLog.log({ orgId, actorId, action, resourceId, metadata })

  const resolveEmployeeScope = async (
    actorId: string,
    orgId: string
  ): Promise<EmployeeScopeFilter> => {
    const resolved = await deps.scope?.resolve(actorId, orgId)
    const scope = resolved?.scope ?? "all"
    if (scope === "all") return { kind: "all" }
    // A present resolver is authoritative: employeeId null means
    // unlinked or an explicit deny of scope_own (#464), so there is
    // no findEmployeeByUserId fallback — that would resurrect the
    // denied actor's own rows. The fallback is only for an absent
    // resolver (unit fakes).
    const employeeId = resolved
      ? resolved.employeeId
      : ((await deps.employee.findEmployeeByUserId(orgId, actorId))?.id ??
        null)
    if (!employeeId) return { kind: "none" }
    if (scope === "own") return { kind: "employee", employeeIds: [employeeId] }
    const directReports = await deps.employee.findDirectReportIds(
      orgId,
      employeeId
    )
    return { kind: "employee", employeeIds: [employeeId, ...directReports] }
  }

  const isEmployeeVisible = (
    filter: EmployeeScopeFilter,
    employeeId: string
  ): boolean => {
    if (filter.kind === "all") return true
    if (filter.kind === "none") return false
    return filter.employeeIds.includes(employeeId)
  }

  const dtosFor = async (
    orgId: string,
    rows: Parameters<typeof toEnrollmentDto>[0][]
  ): Promise<EnrollmentDto[]> => {
    const [names, sessionRows] = await Promise.all([
      deps.employee.findEmployeeNames(
        orgId,
        rows.map((r) => r.employeeId)
      ),
      sessions.findByIds(
        orgId,
        rows.map((r) => r.sessionId)
      ),
    ])
    const courseRows = await courses.findByIds(
      orgId,
      sessionRows.map((s) => s.courseId)
    )
    const sessionById = new Map(sessionRows.map((s) => [s.id, s]))
    const courseById = new Map(courseRows.map((c) => [c.id, c]))
    return rows.map((r) => {
      const session = sessionById.get(r.sessionId) ?? null
      return toEnrollmentDto(
        r,
        names.get(r.employeeId) ?? null,
        session,
        session ? (courseById.get(session.courseId) ?? null) : null
      )
    })
  }

  const dtoFor = async (
    orgId: string,
    row: Parameters<typeof toEnrollmentDto>[0]
  ): Promise<EnrollmentDto> => {
    const [dto] = await dtosFor(orgId, [row])
    return dto as EnrollmentDto
  }

  /* ---------------------------------------------------------------- create */

  async function create(
    actorId: string,
    orgId: string,
    input: CreateEnrollmentInput
  ): Promise<Result<EnrollmentDto, Code>> {
    if (!(await can(actorId, P.ENROLLMENT_CREATE, orgId)))
      return toFailure(forbidden())
    const gate = await assertModuleEnabled(orgId)
    if (!gate.ok) return toFailure(gate)

    const employee = await deps.employee.findEmployee(orgId, input.employeeId)
    if (!employee) {
      return fail({
        error: TrainingErrorCode.HR_ENROLLMENT_EMPLOYEE_NOT_FOUND,
        msg: "Employee not found",
      })
    }
    // Creating for an employee outside the actor's scope is a scope
    // denial (403): there is no row yet to answer 404 for.
    const scope = await resolveEmployeeScope(actorId, orgId)
    if (!isEmployeeVisible(scope, input.employeeId)) {
      return fail({
        error: TrainingErrorCode.HR_ENROLLMENT_FORBIDDEN,
        msg: "You do not have permission to perform this enrollment action",
      })
    }
    if (!employeeCanEnroll(employee.status)) {
      return fail({
        error: TrainingErrorCode.HR_ENROLLMENT_EMPLOYEE_INACTIVE,
        msg: "Only an active employee can be enrolled",
      })
    }

    const outcome = await enrollments.transaction(async (tx) => {
      // Capacity transaction (D-TRN-5, AC1): lock the session row,
      // then duplicate + seat count + insert all read the same
      // serialised state. Lock order is session first everywhere.
      const session = await sessions.findById(orgId, input.sessionId, tx, {
        lock: true,
      })
      if (!session) return "session-not-found" as const
      if (!sessionAcceptsEnrollments(session.status))
        return "bad-session-state" as const
      const duplicate = await enrollments.findActiveDuplicate(
        orgId,
        input.sessionId,
        input.employeeId,
        tx
      )
      if (duplicate) return "duplicate" as const
      const seats = await enrollments.countSeatConsuming(
        orgId,
        input.sessionId,
        tx
      )
      if (!sessionHasFreeSeat(session.capacity, seats))
        return "full" as const
      return enrollments.insert(
        orgId,
        {
          sessionId: input.sessionId,
          employeeId: input.employeeId,
          status: "ENROLLED",
          result: null,
          notes: input.notes ?? null,
          createdBy: actorId,
        },
        tx
      )
    })
    if (outcome === "session-not-found") {
      return fail({
        error: TrainingErrorCode.HR_ENROLLMENT_SESSION_NOT_FOUND,
        msg: "Session not found",
      })
    }
    if (outcome === "bad-session-state") return toFailure(invalidState())
    if (outcome === "duplicate") {
      return fail({
        error: TrainingErrorCode.HR_ENROLLMENT_DUPLICATE,
        msg: "This employee is already enrolled in this session",
      })
    }
    if (outcome === "full") return toFailure(sessionFull())

    const dto = await dtoFor(orgId, outcome)
    await audit(orgId, actorId, TRAINING_AUDIT_EVENTS.ENROLLMENT_CREATED, dto.id)
    return ok({ data: dto, msg: "Enrollment created" })
  }

  /* ------------------------------------------------------------------- get */

  async function get(
    actorId: string,
    orgId: string,
    id: string
  ): Promise<Result<EnrollmentDto, Code>> {
    if (!(await can(actorId, P.ENROLLMENT_READ, orgId)))
      return toFailure(forbidden())

    const row = await enrollments.findById(orgId, id)
    if (!row) return toFailure(enrollmentNotFound())
    const scope = await resolveEmployeeScope(actorId, orgId)
    if (!isEmployeeVisible(scope, row.employeeId))
      return toFailure(enrollmentNotFound())
    return ok({ data: await dtoFor(orgId, row), msg: "Enrollment retrieved" })
  }

  /* ------------------------------------------------------------------ list */

  async function list(
    actorId: string,
    orgId: string,
    query: EnrollmentOffsetListQuery
  ): Promise<Result<EnrollmentOffsetListResponse, Code>> {
    if (!(await can(actorId, P.ENROLLMENT_LIST, orgId)))
      return toFailure(forbidden())

    const scope = await resolveEmployeeScope(actorId, orgId)
    if (scope.kind === "none") {
      return ok({
        data: { items: [], total: 0, page: query.page, pageSize: query.pageSize },
        msg: "Enrollments retrieved",
      })
    }
    // An actor asking for another employee's enrollments gets an
    // empty page, never a 403 that leaks whether rows exist.
    if (
      scope.kind === "employee" &&
      query.employeeId &&
      !scope.employeeIds.includes(query.employeeId)
    ) {
      return ok({
        data: { items: [], total: 0, page: query.page, pageSize: query.pageSize },
        msg: "Enrollments retrieved",
      })
    }
    const { rows, total } = await enrollments.list(orgId, {
      sessionId: query.sessionId,
      employeeId: query.employeeId,
      status: query.status,
      employeeIds: scope.kind === "employee" ? scope.employeeIds : undefined,
      page: query.page,
      pageSize: query.pageSize,
    })
    return ok({
      data: {
        items: await dtosFor(orgId, rows),
        total,
        page: query.page,
        pageSize: query.pageSize,
      },
      msg: "Enrollments retrieved",
    })
  }

  /* ---------------------------------------------------------------- update */

  async function update(
    actorId: string,
    orgId: string,
    id: string,
    input: UpdateEnrollmentInput
  ): Promise<Result<EnrollmentDto, Code>> {
    if (!(await can(actorId, P.ENROLLMENT_UPDATE, orgId)))
      return toFailure(forbidden())
    const gate = await assertModuleEnabled(orgId)
    if (!gate.ok) return toFailure(gate)

    const scope = await resolveEmployeeScope(actorId, orgId)
    const before = await enrollments.findById(orgId, id)
    if (!before || !isEmployeeVisible(scope, before.employeeId))
      return toFailure(enrollmentNotFound())

    const outcome = await enrollments.transaction(async (tx) => {
      // Lock order session -> enrollment, matching create: an
      // ABSENT -> ATTENDED correction takes a seat, so the capacity
      // count must serialise with concurrent creates (AC1).
      const session = await sessions.findById(orgId, before.sessionId, tx, {
        lock: true,
      })
      const existing = await enrollments.findById(orgId, id, tx, {
        lock: true,
      })
      if (!existing) return null
      const nextStatus = input.status ?? existing.status
      if (!canMoveEnrollmentStatus(existing.status, nextStatus))
        return "bad-transition" as const
      const nextResult =
        input.result !== undefined
          ? input.result
          : nextStatus === "ATTENDED"
            ? existing.result
            : null
      // `result` is only meaningful with ATTENDED (DB check mirrors).
      if (nextResult !== null && nextStatus !== "ATTENDED")
        return "bad-result" as const
      const takesSeat =
        !isSeatConsuming(existing.status) && isSeatConsuming(nextStatus)
      if (takesSeat) {
        if (!session) return "bad-session-state" as const
        const seats = await enrollments.countSeatConsuming(
          orgId,
          existing.sessionId,
          tx
        )
        if (!sessionHasFreeSeat(session.capacity, seats))
          return "full" as const
      }
      const patch: EnrollmentPatch = { status: nextStatus, result: nextResult }
      if (input.notes !== undefined) patch.notes = input.notes
      const updated = await enrollments.update(orgId, id, patch, tx)
      return updated ? { row: updated, wasStatus: existing.status } : null
    })
    if (outcome === null) return toFailure(enrollmentNotFound())
    if (outcome === "full") return toFailure(sessionFull())
    if (
      outcome === "bad-transition" ||
      outcome === "bad-result" ||
      outcome === "bad-session-state"
    ) {
      return toFailure(invalidState())
    }

    const dto = await dtoFor(orgId, outcome.row)
    const cancelled =
      outcome.wasStatus !== "CANCELLED" && outcome.row.status === "CANCELLED"
    await audit(
      orgId,
      actorId,
      cancelled
        ? TRAINING_AUDIT_EVENTS.ENROLLMENT_CANCELLED
        : TRAINING_AUDIT_EVENTS.ENROLLMENT_UPDATED,
      dto.id
    )
    return ok({ data: dto, msg: "Enrollment updated" })
  }

  /* ---------------------------------------------------------------- delete */

  async function remove(
    actorId: string,
    orgId: string,
    id: string
  ): Promise<Result<{ id: string }, Code>> {
    if (!(await can(actorId, P.ENROLLMENT_DELETE, orgId)))
      return toFailure(forbidden())
    const gate = await assertModuleEnabled(orgId)
    if (!gate.ok) return toFailure(gate)

    const scope = await resolveEmployeeScope(actorId, orgId)
    const outcome = await enrollments.transaction(async (tx) => {
      const existing = await enrollments.findById(orgId, id, tx, {
        lock: true,
      })
      if (!existing) return null
      if (!isEmployeeVisible(scope, existing.employeeId))
        return "hidden" as const
      if (!canDeleteEnrollment(existing.status)) return "bad-state" as const
      return enrollments.softDelete(orgId, id, tx)
    })
    if (outcome === null || outcome === "hidden")
      return toFailure(enrollmentNotFound())
    if (outcome === "bad-state") return toFailure(invalidState())

    await audit(orgId, actorId, TRAINING_AUDIT_EVENTS.ENROLLMENT_DELETED, id)
    return ok({ data: { id }, msg: "Enrollment deleted" })
  }

  return { create, get, list, update, remove }
}
