import { fail, ok, type Result } from "@avuny/utils"
import {
  PERFORMANCE_AUDIT_EVENTS,
  PerformanceErrorCode,
  type CreateGoalInput,
  type GoalDto,
  type GoalOffsetListQuery,
  type GoalOffsetListResponse,
  type MyGoalsQuery,
  type MyGoalsResponse,
  type UpdateGoalInput,
} from "@avuny/contracts/performance"
import {
  RoleErrorCode,
  type ActivityLogAction,
  type PermissionKey,
} from "@avuny/contracts"
import { PERFORMANCE_PERMISSIONS as P } from "./performance.permissions.js"
import type { GoalPatch } from "./goal.repository.js"
import { toGoalDto } from "./performance.mapper.js"
import {
  canDeleteGoal,
  canMoveGoalStatus,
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

const goalNotFound = (): Failure => ({
  ok: false as const,
  error: PerformanceErrorCode.HR_GOAL_NOT_FOUND,
  msg: "Goal not found",
})

const toFailure = (outcome: Failure) =>
  fail({ error: outcome.error, msg: outcome.msg })

/**
 * Resolved scope for employee-owned rows (D-PERF-9). Goals carry an
 * employeeId, so "own" / "direct-reports" resolve to employee id sets.
 */
type EmployeeScopeFilter =
  | { kind: "all" }
  | { kind: "employee"; employeeIds: string[] }
  | { kind: "none" }

export function createGoalService(deps: PerformanceServiceDeps) {
  const goals = deps.goals
  const cycles = deps.cycles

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
   * Scope filter for list/get (D-EMP-8 pattern). The live resolver
   * (#464) reads `hr_scope` grants; no scope grant resolves to "own".
   */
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
    return {
      kind: "employee",
      employeeIds: [employeeId, ...directReports],
    }
  }

  const isEmployeeVisible = (
    filter: EmployeeScopeFilter,
    employeeId: string
  ): boolean => {
    if (filter.kind === "all") return true
    if (filter.kind === "none") return false
    return filter.employeeIds.includes(employeeId)
  }

  /**
   * Employee display names for a page of rows: one port call, no N+1.
   * The DTO carries the name so the web never joins it from a roster
   * page (002 review 7604287714).
   */
  const employeeNames = async (
    orgId: string,
    employeeIds: readonly string[]
  ): Promise<Map<string, string>> =>
    deps.employee.findEmployeeNames(orgId, [...new Set(employeeIds)])

  const employeeName = async (
    orgId: string,
    employeeId: string
  ): Promise<string | null> =>
    (await employeeNames(orgId, [employeeId])).get(employeeId) ?? null

  /* ---------------------------------------------------------------- create */

  async function create(
    actorId: string,
    orgId: string,
    input: CreateGoalInput
  ): Promise<Result<GoalDto, Code>> {
    if (!(await can(actorId, P.GOAL_CREATE, orgId)))
      return toFailure(forbidden())
    const gate = await assertModuleEnabled(orgId)
    if (!gate.ok) return toFailure(gate)

    const employee = await deps.employee.findEmployee(orgId, input.employeeId)
    if (!employee) {
      return fail({
        error: PerformanceErrorCode.HR_GOAL_EMPLOYEE_NOT_FOUND,
        msg: "Employee not found",
      })
    }
    // Creating for an employee outside the actor's scope is a scope
    // denial (403): there is no row yet to answer 404 for.
    const scope = await resolveEmployeeScope(actorId, orgId)
    if (!isEmployeeVisible(scope, input.employeeId)) {
      return fail({
        error: PerformanceErrorCode.HR_GOAL_FORBIDDEN,
        msg: "You do not have permission to perform this goal action",
      })
    }

    if (input.cycleId) {
      const cycle = await cycles.findById(orgId, input.cycleId)
      if (!cycle) {
        return fail({
          error: PerformanceErrorCode.HR_REVIEW_CYCLE_NOT_FOUND,
          msg: "Review cycle not found",
        })
      }
      if (isCycleClosed(cycle.status)) {
        return fail({
          error: PerformanceErrorCode.HR_GOAL_INVALID_STATE,
          msg: "This goal cannot change in its current state",
        })
      }
    }

    const row = await goals.transaction(async (tx) => {
      return goals.insert(
        orgId,
        {
          employeeId: input.employeeId,
          cycleId: input.cycleId ?? null,
          title: input.title,
          target: input.target ?? null,
          weightBps: input.weightBps,
          dueDate: input.dueDate ?? null,
          progress: input.progress ?? 0,
          status: "DRAFT",
          createdBy: actorId,
        },
        tx
      )
    })

    const dto = toGoalDto(row, await employeeName(orgId, row.employeeId))
    await audit(
      orgId,
      actorId,
      PERFORMANCE_AUDIT_EVENTS.GOAL_CREATED,
      dto.id
    )
    return ok({ data: dto, msg: "Goal created" })
  }

  /* ------------------------------------------------------------------- get */

  async function get(
    actorId: string,
    orgId: string,
    id: string
  ): Promise<Result<GoalDto, Code>> {
    if (!(await can(actorId, P.GOAL_READ, orgId)))
      return toFailure(forbidden())

    const row = await goals.findById(orgId, id)
    if (!row) return toFailure(goalNotFound())
    const scope = await resolveEmployeeScope(actorId, orgId)
    if (!isEmployeeVisible(scope, row.employeeId))
      return toFailure(goalNotFound())
    return ok({
      data: toGoalDto(row, await employeeName(orgId, row.employeeId)),
      msg: "Goal retrieved",
    })
  }

  /* ------------------------------------------------------------------ list */

  async function list(
    actorId: string,
    orgId: string,
    query: GoalOffsetListQuery
  ): Promise<Result<GoalOffsetListResponse, Code>> {
    if (!(await can(actorId, P.GOAL_LIST, orgId)))
      return toFailure(forbidden())

    const scope = await resolveEmployeeScope(actorId, orgId)
    if (scope.kind === "none") {
      return ok({
        data: { items: [], total: 0, page: query.page, pageSize: query.pageSize },
        msg: "Goals retrieved",
      })
    }
    // An actor asking for another employee's goals gets an empty page,
    // never a 403 that leaks whether rows exist.
    if (
      scope.kind === "employee" &&
      query.employeeId &&
      !scope.employeeIds.includes(query.employeeId)
    ) {
      return ok({
        data: { items: [], total: 0, page: query.page, pageSize: query.pageSize },
        msg: "Goals retrieved",
      })
    }
    const { rows, total } = await goals.list(orgId, {
      employeeId: query.employeeId,
      cycleId: query.cycleId,
      status: query.status,
      search: query.search || undefined,
      employeeIds:
        scope.kind === "employee" ? scope.employeeIds : undefined,
      page: query.page,
      pageSize: query.pageSize,
    })
    const names = await employeeNames(
      orgId,
      rows.map((r) => r.employeeId)
    )
    return ok({
      data: {
        items: rows.map((r) => toGoalDto(r, names.get(r.employeeId) ?? null)),
        total,
        page: query.page,
        pageSize: query.pageSize,
      },
      msg: "Goals retrieved",
    })
  }

  /* ------------------------------------------------------------- my goals */

  async function listMyGoals(
    actorId: string,
    orgId: string,
    query: MyGoalsQuery
  ): Promise<Result<MyGoalsResponse, Code>> {
    if (!(await can(actorId, P.GOAL_READ, orgId)))
      return toFailure(forbidden())

    // My goals are inherently own-scoped (D-ONB-10 analogue): no
    // read_all bypass, no module gate on the read.
    const resolved = await deps.scope?.resolve(actorId, orgId)
    // A present resolver is authoritative: employeeId null means
    // unlinked or an explicit deny of scope_own (#464), so there is
    // no findEmployeeByUserId fallback — that would resurrect the
    // denied actor's own rows. The fallback is only for an absent
    // resolver (unit fakes).
    const employeeId = resolved
      ? resolved.employeeId
      : ((await deps.employee.findEmployeeByUserId(orgId, actorId))?.id ??
        null)
    if (!employeeId) {
      return ok({
        data: { items: [], total: 0, page: query.page, pageSize: query.pageSize },
        msg: "My goals retrieved",
      })
    }
    const { rows, total } = await goals.list(orgId, {
      employeeId,
      status: query.status,
      page: query.page,
      pageSize: query.pageSize,
    })
    const names = await employeeNames(
      orgId,
      rows.map((r) => r.employeeId)
    )
    return ok({
      data: {
        items: rows.map((r) => toGoalDto(r, names.get(r.employeeId) ?? null)),
        total,
        page: query.page,
        pageSize: query.pageSize,
      },
      msg: "My goals retrieved",
    })
  }

  /* ---------------------------------------------------------------- update */

  async function update(
    actorId: string,
    orgId: string,
    id: string,
    input: UpdateGoalInput
  ): Promise<Result<GoalDto, Code>> {
    if (!(await can(actorId, P.GOAL_UPDATE, orgId)))
      return toFailure(forbidden())
    const gate = await assertModuleEnabled(orgId)
    if (!gate.ok) return toFailure(gate)

    const scope = await resolveEmployeeScope(actorId, orgId)

    // A goal in a CLOSED cycle is read-only (R2): the cycle's closed
    // weights are the ones the review closed on.
    const cycleIsClosed = async (cycleId: string | null): Promise<boolean> => {
      if (!cycleId) return false
      const cycle = await cycles.findById(orgId, cycleId)
      return cycle !== null && isCycleClosed(cycle.status)
    }

    if (input.cycleId) {
      const target = await cycles.findById(orgId, input.cycleId)
      if (!target) {
        return fail({
          error: PerformanceErrorCode.HR_REVIEW_CYCLE_NOT_FOUND,
          msg: "Review cycle not found",
        })
      }
      if (isCycleClosed(target.status)) {
        return fail({
          error: PerformanceErrorCode.HR_GOAL_INVALID_STATE,
          msg: "This goal cannot change in its current state",
        })
      }
    }

    const patch: GoalPatch = {}
    if (input.cycleId !== undefined) patch.cycleId = input.cycleId
    if (input.title !== undefined) patch.title = input.title
    if (input.target !== undefined) patch.target = input.target
    if (input.weightBps !== undefined) patch.weightBps = input.weightBps
    if (input.dueDate !== undefined) patch.dueDate = input.dueDate
    if (input.progress !== undefined) patch.progress = input.progress

    const row = await goals.transaction(async (tx) => {
      const existing = await goals.findById(orgId, id, tx, { lock: true })
      if (!existing) return null
      if (!isEmployeeVisible(scope, existing.employeeId)) return "hidden" as const
      if (await cycleIsClosed(existing.cycleId)) return "closed" as const
      if (input.status !== undefined) {
        if (!canMoveGoalStatus(existing.status, input.status))
          return "bad-transition" as const
        patch.status = input.status
      }
      return goals.update(orgId, id, patch, tx)
    })
    if (row === null) return toFailure(goalNotFound())
    if (row === "hidden") return toFailure(goalNotFound())
    if (row === "closed" || row === "bad-transition") {
      return fail({
        error: PerformanceErrorCode.HR_GOAL_INVALID_STATE,
        msg: "This goal cannot change in its current state",
      })
    }

    const dto = toGoalDto(row, await employeeName(orgId, row.employeeId))
    await audit(
      orgId,
      actorId,
      PERFORMANCE_AUDIT_EVENTS.GOAL_UPDATED,
      dto.id
    )
    return ok({ data: dto, msg: "Goal updated" })
  }

  /* ---------------------------------------------------------------- delete */

  async function remove(
    actorId: string,
    orgId: string,
    id: string
  ): Promise<Result<{ id: string }, Code>> {
    if (!(await can(actorId, P.GOAL_DELETE, orgId)))
      return toFailure(forbidden())
    const gate = await assertModuleEnabled(orgId)
    if (!gate.ok) return toFailure(gate)

    const scope = await resolveEmployeeScope(actorId, orgId)

    const row = await goals.transaction(async (tx) => {
      const existing = await goals.findById(orgId, id, tx, { lock: true })
      if (!existing) return null
      if (!isEmployeeVisible(scope, existing.employeeId)) return "hidden" as const
      if (!canDeleteGoal(existing.status)) return "bad-state" as const
      if (existing.cycleId) {
        const cycle = await cycles.findById(orgId, existing.cycleId, tx)
        if (cycle && isCycleClosed(cycle.status)) return "bad-state" as const
      }
      return goals.softDelete(orgId, id, tx)
    })
    if (row === null) return toFailure(goalNotFound())
    if (row === "hidden") return toFailure(goalNotFound())
    if (row === "bad-state") {
      return fail({
        error: PerformanceErrorCode.HR_GOAL_INVALID_STATE,
        msg: "This goal cannot change in its current state",
      })
    }

    await audit(
      orgId,
      actorId,
      PERFORMANCE_AUDIT_EVENTS.GOAL_DELETED,
      id
    )
    return ok({ data: { id }, msg: "Goal deleted" })
  }

  return {
    create,
    get,
    list,
    listMyGoals,
    update,
    remove,
  }
}
