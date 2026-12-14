import { fail, ok, type Result } from "@avuny/utils"
import {
  TRAINING_AUDIT_EVENTS,
  TrainingErrorCode,
  type CreateTrainingSessionInput,
  type TrainingSessionDto,
  type TrainingSessionOffsetListQuery,
  type TrainingSessionOffsetListResponse,
  type UpdateTrainingSessionInput,
} from "@avuny/contracts/training"
import {
  RoleErrorCode,
  type ActivityLogAction,
  type PermissionKey,
} from "@avuny/contracts"
import { TRAINING_PERMISSIONS as P } from "./training.permissions.js"
import type { TrainingSessionPatch } from "./session.repository.js"
import { toTrainingSessionDto } from "./training.mapper.js"
import {
  canDeleteSession,
  canMoveSessionStatus,
  capacityCoversSeats,
  isCourseArchived,
  isSessionTerminal,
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

const sessionNotFound = (): Failure => ({
  ok: false as const,
  error: TrainingErrorCode.HR_TRAINING_SESSION_NOT_FOUND,
  msg: "Session not found",
})

const invalidState = (): Failure => ({
  ok: false as const,
  error: TrainingErrorCode.HR_TRAINING_SESSION_INVALID_STATE,
  msg: "This session cannot change in its current state",
})

const toFailure = (outcome: Failure) =>
  fail({ error: outcome.error, msg: outcome.msg })

/**
 * Training session service (HR 11, #475, D-TRN-3). Sessions are org
 * catalog like courses: scope does not narrow reads (D-TRN-8).
 * Permission first, then the module gate on writes; reads stay open
 * while the module is off (D-TRN-12). Capacity is enforced at
 * enrollment time inside the enrollment transaction (D-TRN-5); this
 * service only guards shrinking capacity below seats already taken.
 */
export function createTrainingSessionService(deps: TrainingServiceDeps) {
  const sessions = deps.sessions
  const courses = deps.courses
  const enrollments = deps.enrollments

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

  const dtoFor = async (
    orgId: string,
    row: Parameters<typeof toTrainingSessionDto>[0]
  ): Promise<TrainingSessionDto> => {
    const [course, seatCounts] = await Promise.all([
      courses.findById(orgId, row.courseId),
      enrollments.countSeatConsumingBySessionIds(orgId, [row.id]),
    ])
    return toTrainingSessionDto(row, course, seatCounts.get(row.id) ?? 0)
  }

  const trainerExists = async (
    orgId: string,
    trainerEmployeeId: string | null | undefined
  ): Promise<boolean> => {
    if (!trainerEmployeeId) return true
    return (await deps.employee.findEmployee(orgId, trainerEmployeeId)) !== null
  }

  /* ---------------------------------------------------------------- create */

  async function create(
    actorId: string,
    orgId: string,
    input: CreateTrainingSessionInput
  ): Promise<Result<TrainingSessionDto, Code>> {
    if (!(await can(actorId, P.SESSION_CREATE, orgId)))
      return toFailure(forbidden())
    const gate = await assertModuleEnabled(orgId)
    if (!gate.ok) return toFailure(gate)

    const course = await courses.findById(orgId, input.courseId)
    if (!course) {
      return fail({
        error: TrainingErrorCode.HR_TRAINING_SESSION_COURSE_NOT_FOUND,
        msg: "Course not found",
      })
    }
    // An archived course is retired: no new sessions run for it
    // (archive instead of delete, D-TRN-2). Recorded in the R2 log.
    if (isCourseArchived(course.status)) return toFailure(invalidState())
    if (!(await trainerExists(orgId, input.trainerEmployeeId))) {
      return fail({
        error: TrainingErrorCode.HR_TRAINING_SESSION_TRAINER_NOT_FOUND,
        msg: "Trainer not found",
      })
    }

    const row = await sessions.transaction(async (tx) =>
      sessions.insert(
        orgId,
        {
          courseId: input.courseId,
          titleEn: input.titleEn ?? null,
          titleAr: input.titleAr ?? null,
          startsAt: new Date(input.startsAt),
          endsAt: new Date(input.endsAt),
          location: input.location ?? null,
          capacity: input.capacity,
          trainerEmployeeId: input.trainerEmployeeId ?? null,
          trainerName: input.trainerName ?? null,
          status: "DRAFT",
          createdBy: actorId,
        },
        tx
      )
    )

    const dto = toTrainingSessionDto(row, course, 0)
    await audit(orgId, actorId, TRAINING_AUDIT_EVENTS.SESSION_CREATED, dto.id)
    return ok({ data: dto, msg: "Session created" })
  }

  /* ------------------------------------------------------------------- get */

  async function get(
    actorId: string,
    orgId: string,
    id: string
  ): Promise<Result<TrainingSessionDto, Code>> {
    if (!(await can(actorId, P.SESSION_READ, orgId)))
      return toFailure(forbidden())

    const row = await sessions.findById(orgId, id)
    if (!row) return toFailure(sessionNotFound())
    return ok({ data: await dtoFor(orgId, row), msg: "Session retrieved" })
  }

  /* ------------------------------------------------------------------ list */

  async function list(
    actorId: string,
    orgId: string,
    query: TrainingSessionOffsetListQuery
  ): Promise<Result<TrainingSessionOffsetListResponse, Code>> {
    if (!(await can(actorId, P.SESSION_LIST, orgId)))
      return toFailure(forbidden())

    const { rows, total } = await sessions.list(orgId, {
      courseId: query.courseId,
      status: query.status,
      search: query.search || undefined,
      page: query.page,
      pageSize: query.pageSize,
    })
    const [courseRows, seatCounts] = await Promise.all([
      courses.findByIds(
        orgId,
        rows.map((r) => r.courseId)
      ),
      enrollments.countSeatConsumingBySessionIds(
        orgId,
        rows.map((r) => r.id)
      ),
    ])
    const courseById = new Map(courseRows.map((c) => [c.id, c]))
    return ok({
      data: {
        items: rows.map((r) =>
          toTrainingSessionDto(
            r,
            courseById.get(r.courseId) ?? null,
            seatCounts.get(r.id) ?? 0
          )
        ),
        total,
        page: query.page,
        pageSize: query.pageSize,
      },
      msg: "Sessions retrieved",
    })
  }

  /* ---------------------------------------------------------------- update */

  async function update(
    actorId: string,
    orgId: string,
    id: string,
    input: UpdateTrainingSessionInput
  ): Promise<Result<TrainingSessionDto, Code>> {
    if (!(await can(actorId, P.SESSION_UPDATE, orgId)))
      return toFailure(forbidden())
    const gate = await assertModuleEnabled(orgId)
    if (!gate.ok) return toFailure(gate)

    if (
      input.trainerEmployeeId !== undefined &&
      !(await trainerExists(orgId, input.trainerEmployeeId))
    ) {
      return fail({
        error: TrainingErrorCode.HR_TRAINING_SESSION_TRAINER_NOT_FOUND,
        msg: "Trainer not found",
      })
    }

    const patch: TrainingSessionPatch = {}
    if (input.titleEn !== undefined) patch.titleEn = input.titleEn
    if (input.titleAr !== undefined) patch.titleAr = input.titleAr
    if (input.startsAt !== undefined) patch.startsAt = new Date(input.startsAt)
    if (input.endsAt !== undefined) patch.endsAt = new Date(input.endsAt)
    if (input.location !== undefined) patch.location = input.location
    if (input.capacity !== undefined) patch.capacity = input.capacity
    if (input.trainerEmployeeId !== undefined)
      patch.trainerEmployeeId = input.trainerEmployeeId
    if (input.trainerName !== undefined) patch.trainerName = input.trainerName

    const outcome = await sessions.transaction(async (tx) => {
      // Lock the session row: the capacity-shrink guard counts seats
      // under the same lock enrollment creates serialise on (D-TRN-5),
      // so a shrink cannot race a create past the new capacity.
      const existing = await sessions.findById(orgId, id, tx, { lock: true })
      if (!existing) return null
      const nextStatus = input.status ?? existing.status
      if (!canMoveSessionStatus(existing.status, nextStatus))
        return "bad-transition" as const
      // Terminal sessions are read-only: only a no-op status repeat
      // with no other field changes is allowed through.
      const changesFields = Object.keys(patch).length > 0
      if (isSessionTerminal(existing.status) && changesFields)
        return "bad-transition" as const
      const startsAt = patch.startsAt ?? existing.startsAt
      const endsAt = patch.endsAt ?? existing.endsAt
      if (endsAt.getTime() <= startsAt.getTime())
        return "bad-period" as const
      if (patch.capacity !== undefined) {
        const seats = await enrollments.countSeatConsuming(orgId, id, tx)
        if (!capacityCoversSeats(patch.capacity, seats))
          return "capacity-shrink" as const
      }
      if (input.status !== undefined) patch.status = input.status
      const updated = await sessions.update(orgId, id, patch, tx)
      return updated ? { row: updated, wasStatus: existing.status } : null
    })
    if (outcome === null) return toFailure(sessionNotFound())
    if (
      outcome === "bad-transition" ||
      outcome === "bad-period" ||
      outcome === "capacity-shrink"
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
        ? TRAINING_AUDIT_EVENTS.SESSION_CANCELLED
        : TRAINING_AUDIT_EVENTS.SESSION_UPDATED,
      dto.id
    )
    return ok({ data: dto, msg: "Session updated" })
  }

  /* ---------------------------------------------------------------- delete */

  async function remove(
    actorId: string,
    orgId: string,
    id: string
  ): Promise<Result<{ id: string }, Code>> {
    if (!(await can(actorId, P.SESSION_DELETE, orgId)))
      return toFailure(forbidden())
    const gate = await assertModuleEnabled(orgId)
    if (!gate.ok) return toFailure(gate)

    const outcome = await sessions.transaction(async (tx) => {
      const existing = await sessions.findById(orgId, id, tx, { lock: true })
      if (!existing) return null
      // Delete only DRAFT with no enrollments; otherwise cancel
      // (D-TRN-3). Enrollments make it referenced whatever the status.
      const enrollmentCount = await enrollments.countBySession(orgId, id, tx)
      if (enrollmentCount > 0) return "referenced" as const
      if (!canDeleteSession(existing.status)) return "bad-state" as const
      return sessions.softDelete(orgId, id, tx)
    })
    if (outcome === null) return toFailure(sessionNotFound())
    if (outcome === "referenced") {
      return fail({
        error: TrainingErrorCode.HR_TRAINING_SESSION_REFERENCED,
        msg: "This session has enrollments and cannot be deleted; cancel it instead",
      })
    }
    if (outcome === "bad-state") return toFailure(invalidState())

    await audit(orgId, actorId, TRAINING_AUDIT_EVENTS.SESSION_DELETED, id)
    return ok({ data: { id }, msg: "Session deleted" })
  }

  return { create, get, list, update, remove }
}
