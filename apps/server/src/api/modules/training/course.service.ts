import { fail, ok, type Result } from "@avuny/utils"
import {
  TRAINING_AUDIT_EVENTS,
  TrainingErrorCode,
  type CourseDto,
  type CourseOffsetListQuery,
  type CourseOffsetListResponse,
  type CreateCourseInput,
  type MandatoryTrainingGapsQuery,
  type MandatoryTrainingGapsResponse,
  type UpdateCourseInput,
} from "@avuny/contracts/training"
import {
  RoleErrorCode,
  type ActivityLogAction,
  type PermissionKey,
} from "@avuny/contracts"
import { TRAINING_PERMISSIONS as P } from "./training.permissions.js"
import type { CoursePatch } from "./course.repository.js"
import { toCourseDto, toMandatoryTrainingGapDto } from "./training.mapper.js"
import { canMoveCourseStatus, dateInTimeZone } from "./training.rules.js"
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

const courseNotFound = (): Failure => ({
  ok: false as const,
  error: TrainingErrorCode.HR_COURSE_NOT_FOUND,
  msg: "Course not found",
})

const toFailure = (outcome: Failure) =>
  fail({ error: outcome.error, msg: outcome.msg })

/**
 * Course catalog service (HR 11, #475, D-TRN-2). Courses are the org
 * catalog: scope does not narrow reads (D-TRN-8); writes need the
 * action grant. Permission first, then the module gate on writes;
 * reads stay open while the module is off (D-TRN-12). No cost/money
 * fields and no accounting posting (expense link deferred, named).
 */
export function createCourseService(deps: TrainingServiceDeps) {
  const courses = deps.courses
  const sessions = deps.sessions
  const certifications = deps.certifications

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

  const countsFor = async (orgId: string, courseIds: readonly string[]) => {
    const [sessionCounts, certificationCounts] = await Promise.all([
      sessions.countByCourseIds(orgId, courseIds),
      certifications.countByCourseIds(orgId, courseIds),
    ])
    return (courseId: string) => ({
      sessionCount: sessionCounts.get(courseId) ?? 0,
      certificationCount: certificationCounts.get(courseId) ?? 0,
    })
  }

  /* ---------------------------------------------------------------- create */

  async function create(
    actorId: string,
    orgId: string,
    input: CreateCourseInput
  ): Promise<Result<CourseDto, Code>> {
    if (!(await can(actorId, P.COURSE_CREATE, orgId)))
      return toFailure(forbidden())
    const gate = await assertModuleEnabled(orgId)
    if (!gate.ok) return toFailure(gate)

    const taken = await courses.findByCode(orgId, input.code)
    if (taken) {
      return fail({
        error: TrainingErrorCode.HR_COURSE_CODE_TAKEN,
        msg: "A course with this code already exists",
      })
    }

    const row = await courses.transaction(async (tx) =>
      courses.insert(
        orgId,
        {
          code: input.code,
          nameEn: input.nameEn,
          nameAr: input.nameAr,
          descriptionEn: input.descriptionEn ?? null,
          descriptionAr: input.descriptionAr ?? null,
          durationMinutes: input.durationMinutes,
          providerName: input.providerName ?? null,
          mandatory: input.mandatory ?? false,
          validityMonths: input.validityMonths ?? null,
          status: "ACTIVE",
          createdBy: actorId,
        },
        tx
      )
    )

    const dto = toCourseDto(row, { sessionCount: 0, certificationCount: 0 })
    await audit(orgId, actorId, TRAINING_AUDIT_EVENTS.COURSE_CREATED, dto.id)
    return ok({ data: dto, msg: "Course created" })
  }

  /* ------------------------------------------------------------------- get */

  async function get(
    actorId: string,
    orgId: string,
    id: string
  ): Promise<Result<CourseDto, Code>> {
    if (!(await can(actorId, P.COURSE_READ, orgId)))
      return toFailure(forbidden())

    const row = await courses.findById(orgId, id)
    if (!row) return toFailure(courseNotFound())
    const counts = await countsFor(orgId, [row.id])
    return ok({
      data: toCourseDto(row, counts(row.id)),
      msg: "Course retrieved",
    })
  }

  /* ------------------------------------------------------------------ list */

  async function list(
    actorId: string,
    orgId: string,
    query: CourseOffsetListQuery
  ): Promise<Result<CourseOffsetListResponse, Code>> {
    if (!(await can(actorId, P.COURSE_LIST, orgId)))
      return toFailure(forbidden())

    const { rows, total } = await courses.list(orgId, {
      status: query.status,
      mandatory: query.mandatory,
      search: query.search || undefined,
      page: query.page,
      pageSize: query.pageSize,
    })
    const counts = await countsFor(
      orgId,
      rows.map((r) => r.id)
    )
    return ok({
      data: {
        items: rows.map((r) => toCourseDto(r, counts(r.id))),
        total,
        page: query.page,
        pageSize: query.pageSize,
      },
      msg: "Courses retrieved",
    })
  }

  /* ------------------------------------------------------- mandatory gaps */

  /**
   * Mandatory-course gaps (D-TRN-9, R2): mandatory means all active
   * employees in v1 (audience targeting deferred, named). A gap is
   * an active employee with no non-revoked certification for that
   * mandatory ACTIVE course whose expires_on is null or >= today in
   * the organization time zone. Gated on both list keys; a read, so
   * no module gate. The full gap set is computed then paginated —
   * bounded by active employees × mandatory courses.
   */
  async function listMandatoryGaps(
    actorId: string,
    orgId: string,
    query: MandatoryTrainingGapsQuery
  ): Promise<Result<MandatoryTrainingGapsResponse, Code>> {
    if (!(await can(actorId, P.COURSE_LIST, orgId)))
      return toFailure(forbidden())
    if (!(await can(actorId, P.CERTIFICATION_LIST, orgId)))
      return toFailure(forbidden())

    const [mandatoryCourses, activeEmployeeIds, timezone] = await Promise.all([
      courses.listMandatoryActive(orgId),
      deps.employee.findActiveEmployeeIds(orgId),
      deps.organization.getTimezone(orgId),
    ])
    const scopedCourses = query.courseId
      ? mandatoryCourses.filter((c) => c.id === query.courseId)
      : mandatoryCourses
    const today = dateInTimeZone(deps.clock?.now() ?? new Date(), timezone)
    const coverage = await certifications.listMandatoryCoverage(
      orgId,
      scopedCourses.map((c) => c.id),
      today
    )
    const covered = new Set(
      coverage.map((c) => `${c.employeeId}:${c.courseId}`)
    )
    const names = await deps.employee.findEmployeeNames(
      orgId,
      activeEmployeeIds
    )

    const gaps = scopedCourses.flatMap((course) =>
      activeEmployeeIds
        .filter((employeeId) => !covered.has(`${employeeId}:${course.id}`))
        .map((employeeId) =>
          toMandatoryTrainingGapDto(
            course,
            employeeId,
            names.get(employeeId) ?? null
          )
        )
    )
    const search = query.search?.toLowerCase()
    const filtered = search
      ? gaps.filter((g) =>
          [g.courseCode, g.courseNameEn, g.courseNameAr, g.employeeName]
            .filter((v): v is string => v !== null)
            .some((v) => v.toLowerCase().includes(search))
        )
      : gaps
    filtered.sort(
      (a, b) =>
        a.courseCode.localeCompare(b.courseCode) ||
        (a.employeeName ?? "").localeCompare(b.employeeName ?? "") ||
        a.employeeId.localeCompare(b.employeeId)
    )
    const total = filtered.length
    const items = filtered.slice(
      (query.page - 1) * query.pageSize,
      query.page * query.pageSize
    )
    return ok({
      data: { items, total, page: query.page, pageSize: query.pageSize },
      msg: "Mandatory training gaps retrieved",
    })
  }

  /* ---------------------------------------------------------------- update */

  async function update(
    actorId: string,
    orgId: string,
    id: string,
    input: UpdateCourseInput
  ): Promise<Result<CourseDto, Code>> {
    if (!(await can(actorId, P.COURSE_UPDATE, orgId)))
      return toFailure(forbidden())
    const gate = await assertModuleEnabled(orgId)
    if (!gate.ok) return toFailure(gate)

    if (input.code !== undefined) {
      const taken = await courses.findByCode(orgId, input.code)
      if (taken && taken.id !== id) {
        return fail({
          error: TrainingErrorCode.HR_COURSE_CODE_TAKEN,
          msg: "A course with this code already exists",
        })
      }
    }

    const patch: CoursePatch = {}
    if (input.code !== undefined) patch.code = input.code
    if (input.nameEn !== undefined) patch.nameEn = input.nameEn
    if (input.nameAr !== undefined) patch.nameAr = input.nameAr
    if (input.descriptionEn !== undefined)
      patch.descriptionEn = input.descriptionEn
    if (input.descriptionAr !== undefined)
      patch.descriptionAr = input.descriptionAr
    if (input.durationMinutes !== undefined)
      patch.durationMinutes = input.durationMinutes
    if (input.providerName !== undefined)
      patch.providerName = input.providerName
    if (input.mandatory !== undefined) patch.mandatory = input.mandatory
    if (input.validityMonths !== undefined)
      patch.validityMonths = input.validityMonths

    const row = await courses.transaction(async (tx) => {
      const existing = await courses.findById(orgId, id, tx, { lock: true })
      if (!existing) return null
      if (input.status !== undefined) {
        if (!canMoveCourseStatus(existing.status, input.status))
          return "bad-transition" as const
        patch.status = input.status
      }
      return courses.update(orgId, id, patch, tx)
    })
    if (row === null) return toFailure(courseNotFound())
    if (row === "bad-transition") {
      return fail({
        error: TrainingErrorCode.HR_COURSE_INVALID_STATE,
        msg: "This course cannot change in its current state",
      })
    }

    const counts = await countsFor(orgId, [row.id])
    const dto = toCourseDto(row, counts(row.id))
    await audit(orgId, actorId, TRAINING_AUDIT_EVENTS.COURSE_UPDATED, dto.id)
    return ok({ data: dto, msg: "Course updated" })
  }

  /* ---------------------------------------------------------------- delete */

  async function remove(
    actorId: string,
    orgId: string,
    id: string
  ): Promise<Result<{ id: string }, Code>> {
    if (!(await can(actorId, P.COURSE_DELETE, orgId)))
      return toFailure(forbidden())
    const gate = await assertModuleEnabled(orgId)
    if (!gate.ok) return toFailure(gate)

    const outcome = await courses.transaction(async (tx) => {
      const existing = await courses.findById(orgId, id, tx, { lock: true })
      if (!existing) return null
      // Delete refused while sessions/certifications reference the
      // course; archive instead (D-TRN-2).
      const sessionCounts = await sessions.countByCourseIds(orgId, [id], tx)
      const certificationCounts = await certifications.countByCourseIds(
        orgId,
        [id],
        tx
      )
      if (
        (sessionCounts.get(id) ?? 0) > 0 ||
        (certificationCounts.get(id) ?? 0) > 0
      ) {
        return "referenced" as const
      }
      return courses.softDelete(orgId, id, tx)
    })
    if (outcome === null) return toFailure(courseNotFound())
    if (outcome === "referenced") {
      return fail({
        error: TrainingErrorCode.HR_COURSE_REFERENCED,
        msg: "This course still has sessions or certifications and cannot be deleted; archive it instead",
      })
    }

    await audit(orgId, actorId, TRAINING_AUDIT_EVENTS.COURSE_DELETED, id)
    return ok({ data: { id }, msg: "Course deleted" })
  }

  return { create, get, list, listMandatoryGaps, update, remove }
}
