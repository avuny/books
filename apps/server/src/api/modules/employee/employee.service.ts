import { decodeCursor, fail, ok, toCursorPage, type Result } from "@avuny/utils"
import {
  EMPLOYEE_AUDIT_EVENTS,
  EmployeeErrorCode,
  EmployeeOptionCursorSchema,
  type CreateEmployeeInput,
  type DeleteEmployeeResponse,
  type EmployeeDto,
  type EmployeeOffsetListQuery,
  type EmployeeOffsetListResponse,
  type EmployeeOptionsQuery,
  type EmployeeStatus,
  type TerminateEmployeeInput,
  type UpdateEmployeeInput,
} from "@avuny/contracts/employee"
import {
  RoleErrorCode,
  type ActivityLogAction,
  type OptionListResponse,
  type PermissionKey,
  type ProductModuleKey,
} from "@avuny/contracts"
import type { HrEmployee } from "@avuny/db"
import {
  auditSensitiveRead,
  type SensitiveReadSurface,
} from "../hr-security/index.js"
import { toEmployeeDto, toEmployeeListItemDto } from "./employee.mapper.js"
import { EMPLOYEE_PERMISSIONS as P } from "./employee.permissions.js"
import {
  formatEmployeeCode,
  type EmployeeJobHistoryValues,
  type EmployeePatch,
  type EmployeeScopeFilter,
} from "./employee.repository.js"
import {
  canTerminateFrom,
  canTransition,
  hasTerminateReason,
  isDraftDeletable,
  mapPartyNotActiveReason,
} from "./employee.rules.js"
import type {
  CanDisableBlocker,
  CanDisableResult,
  EmployeeScope,
  EmployeeServiceDeps,
} from "./employee.types.js"

type Code = EmployeeErrorCode | RoleErrorCode

/** Sentinel employee id used when a scoped actor has no linked row: matches nothing. */
const ZERO_EMPLOYEE_ID = "00000000-0000-0000-0000-000000000000"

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
  error: EmployeeErrorCode.HR_EMPLOYEE_MODULE_DISABLED,
  msg: "HR is disabled for this organization",
})

const notFound = (): Failure => ({
  ok: false as const,
  error: EmployeeErrorCode.HR_EMPLOYEE_NOT_FOUND,
  msg: "Employee not found",
})

const toFailure = (outcome: Failure) =>
  fail({ error: outcome.error, msg: outcome.msg })

/**
 * Product modules that depend on `hr_core` (SPEC §2: every other HR
 * module dependsOn it). A `canDisable` blocker while any of them is
 * enabled for the organization. This list mirrors the 11 other HR
 * product keys in `product-modules.ts` (hr_core excluded: it is the
 * module being disabled).
 */
const HR_DEPENDENT_MODULES: readonly ProductModuleKey[] = [
  "hr_attendance",
  "hr_leave",
  "hr_payroll",
  "hr_expenses",
  "hr_recruitment",
  "hr_onboarding",
  "hr_performance",
  "hr_training",
  "hr_self_service",
  "hr_reports",
  "hr_extras",
]

/**
 * Employee service (HR 01, #463).
 *
 * Scope (D-EMP-8, security SPEC R3) — applied HERE, in the service;
 * routes only check the permission. Resolution:
 * 1. `deps.scope` resolves the actor to a scope ("all" | "direct-reports"
 *    | "own") plus the actor's own employee row id (via the `user_id`
 *    link). When no resolver is wired, every actor resolves to "all".
 * 2. `list`/`listOptions` pass the scope down to the repository, which
 *    narrows the rows: "own" → only the actor's row; "direct-reports"
 *    → the actor's row plus rows whose `manager_id` is the actor's row.
 * 3. Single-row reads/writes (`get`/`update`/`delete`/`terminate`)
 *    fetch the row first and answer 404 when it is outside the actor's
 *    scope — existence is not leaked across scopes.
 * The live resolver (#464, D-HR-22) reads the actor's `hr_scope`
 * grants: "direct-reports" and "own" are live, and no scope grant
 * resolves to "own". The own/direct-reports paths are also covered
 * by unit tests with a fake resolver.
 *
 * Permission vs gate (D-EMP-5) — lead precedent: the permission check
 * runs FIRST, then the module gate, and only on writes. Reads are not
 * gated, so data stays readable while `hr_core` is disabled (H11).
 *
 * Sensitive fields (D-EMP-3, SPEC R3/H7) — the service asks the
 * permission checker for `read_sensitive:employee` and passes the
 * boolean to the mapper; `get` masks nationalId/birthDate without it,
 * and `list` never carries them at all. Every unmasked disclosure
 * (detail, and create/update/terminate responses) first writes a
 * required `employee.sensitive_read` audit entry (D-HR-21, D-SEC-2/3);
 * if that write fails the response is masked instead. Masked, denied,
 * 404 and list responses write no such entry. No sensitive value ever
 * goes into an audit-log entry or a log line.
 *
 * Employee codes (SPEC R1) — generated per organization as
 * HR-EMP-000001, max existing suffix + 1 inside the write transaction
 * with a row lock; never reused (soft-deleted rows keep their code),
 * never edited.
 *
 * Job history (SPEC R6) — every change to position, department,
 * manager or status writes one row per changed field in the same
 * transaction as the change. History is append-only; no route edits it.
 */
export function createEmployeeService(deps: EmployeeServiceDeps) {
  const repo = deps.repository

  const can = (actorId: string, action: PermissionKey, orgId: string) =>
    deps.permissions.check({ userId: actorId }, action, {
      resourceId: orgId,
      orgId,
    })

  /**
   * Service-level module gate (lead precedent). Permission is checked
   * BEFORE the gate. Reads are not gated — only writes.
   */
  const assertModuleEnabled = async (orgId: string): Promise<Outcome<true>> => {
    const states = await deps.modules.getModuleStates(orgId)
    if (states["hr_core"] !== "enabled") return moduleDisabled()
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
   * D-SEC-2/3 — audit an unmasked disclosure before returning it.
   * False means the required entry failed: rebuild the DTO masked.
   * Callers emit only when `includeSensitive` is true, after any
   * state-change audit entry.
   */
  const auditSensitive = (
    orgId: string,
    actorId: string,
    resourceId: string,
    surface: SensitiveReadSurface
  ) =>
    auditSensitiveRead(deps.activityLog, {
      orgId,
      actorId,
      action: EMPLOYEE_AUDIT_EVENTS.SENSITIVE_READ,
      resourceId,
      grant: P.READ_SENSITIVE,
      surface,
    })

  /** D-EMP-8 — resolve the actor's scope; absent resolver means "all". */
  const resolveScope = async (
    actorId: string,
    orgId: string
  ): Promise<{ scope: EmployeeScope; employeeId: string | null }> => {
    if (!deps.scope) return { scope: "all", employeeId: null }
    return deps.scope.resolve(actorId, orgId)
  }

  /** D-EMP-8 — repository filter for a resolved scope ("all" → none). */
  const scopeFilter = (resolved: {
    scope: EmployeeScope
    employeeId: string | null
  }): EmployeeScopeFilter | undefined => {
    if (resolved.scope === "all") return undefined
    // A scoped actor with no linked employee row sees nothing: the
    // zero UUID matches no row (never fall through to "all").
    return {
      kind: resolved.scope,
      employeeId: resolved.employeeId ?? ZERO_EMPLOYEE_ID,
    }
  }

  /** D-EMP-8 — single-row visibility: out-of-scope rows read as 404. */
  const isVisible = (
    row: HrEmployee,
    resolved: { scope: EmployeeScope; employeeId: string | null }
  ): boolean => {
    if (resolved.scope === "all") return true
    // A scoped actor with no linked employee row sees nothing.
    if (!resolved.employeeId) return false
    if (row.id === resolved.employeeId) return true
    return (
      resolved.scope === "direct-reports" &&
      row.managerId === resolved.employeeId
    )
  }

  /** D-EMP-3 — does the actor hold `read_sensitive:employee`? */
  const canReadSensitive = (actorId: string, orgId: string) =>
    can(actorId, P.READ_SENSITIVE, orgId)

  /**
   * SPEC §3 (D-HR-2) — a supplied `party_id` must be a Party with an
   * active VENDOR role in this organization. Validated through the
   * PartyPort; the service never queries Party tables.
   */
  const assertActiveVendor = async (
    orgId: string,
    partyId: string
  ): Promise<Outcome<true>> => {
    const active = await deps.party.assertActiveVendor(orgId, partyId)
    if (active.ok) return { ok: true as const, value: true as const }
    return stop(
      mapPartyNotActiveReason(active.reason),
      active.reason === "party_inactive"
        ? "The linked vendor is no longer active"
        : "The linked vendor could not be found"
    )
  }

  /**
   * SPEC §4 R4 — one organization member links to at most one employee
   * per organization. `ignoreId` is the row being updated (its own link
   * is fine).
   */
  const assertUserNotLinked = async (
    orgId: string,
    userId: string,
    ignoreId?: string
  ): Promise<Outcome<true>> => {
    const linked = await repo.findByUserId(orgId, userId)
    if (linked && linked.id !== ignoreId) {
      return stop(
        EmployeeErrorCode.HR_EMPLOYEE_USER_ALREADY_LINKED,
        "This organization member is already linked to another employee"
      )
    }
    return { ok: true as const, value: true as const }
  }

  /**
   * SPEC §4 R5 — the manager chain must not cycle. Walks `manager_id`
   * upward from the proposed manager; reaching the employee's own id
   * (or a chain deeper than 100, i.e. already corrupt) is a cycle.
   * Runs inside the write transaction; rows are read with the
   * transaction handle. A manager row that no longer resolves ends the
   * walk (soft references: a dangling link is not a cycle).
   */
  const assertNoManagerCycle = async (
    orgId: string,
    employeeId: string,
    newManagerId: string,
    tx: Parameters<typeof repo.findById>[2]
  ): Promise<Outcome<true>> => {
    let currentId: string | null = newManagerId
    let depth = 0
    while (currentId !== null) {
      if (currentId === employeeId) {
        return stop(
          EmployeeErrorCode.HR_EMPLOYEE_MANAGER_CYCLE,
          "The manager assignment would create a reporting cycle"
        )
      }
      depth += 1
      if (depth > 100) {
        return stop(
          EmployeeErrorCode.HR_EMPLOYEE_MANAGER_CYCLE,
          "The manager assignment would create a reporting cycle"
        )
      }
      const row = await repo.findById(orgId, currentId, tx)
      if (!row) break
      currentId = row.managerId
    }
    return { ok: true as const, value: true as const }
  }

  /* ------------------------------------------------------------------ create */

  async function create(
    actorId: string,
    orgId: string,
    input: CreateEmployeeInput
  ): Promise<Result<EmployeeDto, Code>> {
    if (!(await can(actorId, P.CREATE, orgId))) return toFailure(forbidden())
    const gate = await assertModuleEnabled(orgId)
    if (!gate.ok) return toFailure(gate)

    // SPEC §4 R5: a supplied manager must exist in this organization.
    // A cycle is impossible at creation: the new row is not in any
    // chain yet.
    if (input.managerId !== undefined && input.managerId !== null) {
      const manager = await repo.findById(orgId, input.managerId)
      if (!manager) {
        return toFailure(
          stop(
            EmployeeErrorCode.HR_EMPLOYEE_MANAGER_NOT_FOUND,
            "The manager could not be found in this organization"
          )
        )
      }
    }

    // SPEC §4 R4: the member link must be free in this organization.
    if (input.userId !== undefined && input.userId !== null) {
      const link = await assertUserNotLinked(orgId, input.userId)
      if (!link.ok) return toFailure(link)
    }

    // D-HR-2: an optional vendor link must be an active VENDOR party.
    if (input.partyId !== undefined && input.partyId !== null) {
      const vendor = await assertActiveVendor(orgId, input.partyId)
      if (!vendor.ok) return toFailure(vendor)
    }

    // R1: the code is generated by the service (never client-supplied),
    // max suffix + 1 inside the write transaction with a row lock.
    const row = await repo.transaction(async (tx) => {
      const suffix = await repo.nextCodeSuffix(orgId, tx)
      return repo.insert(
        orgId,
        {
          // Initial status is always DRAFT, set by the service.
          status: "DRAFT",
          code: formatEmployeeCode(suffix),
          firstNameEn: input.firstNameEn,
          lastNameEn: input.lastNameEn,
          firstNameAr: input.firstNameAr ?? null,
          lastNameAr: input.lastNameAr ?? null,
          nationalId: input.nationalId ?? null,
          // Date columns are YYYY-MM-DD strings, never Date objects.
          birthDate: input.birthDate ?? null,
          hireDate: input.hireDate,
          terminationDate: null,
          departmentId: input.departmentId ?? null,
          positionId: input.positionId ?? null,
          branchId: input.branchId ?? null,
          managerId: input.managerId ?? null,
          userId: input.userId ?? null,
          partyId: input.partyId ?? null,
        },
        tx
      )
    })

    const includeSensitive = await canReadSensitive(actorId, orgId)
    let dto = toEmployeeDto(row, includeSensitive)
    // Audit metadata carries the code only — never a sensitive value.
    await audit(orgId, actorId, EMPLOYEE_AUDIT_EVENTS.CREATED, dto.id, {
      code: dto.code,
    })
    if (
      includeSensitive &&
      !(await auditSensitive(orgId, actorId, dto.id, "create"))
    ) {
      dto = toEmployeeDto(row, false)
    }
    return ok({ data: dto, msg: "Employee created" })
  }

  /* ------------------------------------------------------------------ get */

  async function get(
    actorId: string,
    orgId: string,
    id: string
  ): Promise<Result<EmployeeDto, Code>> {
    if (!(await can(actorId, P.READ, orgId))) return toFailure(forbidden())

    const resolved = await resolveScope(actorId, orgId)
    const row = await repo.findById(orgId, id)
    if (!row || !isVisible(row, resolved)) return toFailure(notFound())
    const includeSensitive = await canReadSensitive(actorId, orgId)
    let dto = toEmployeeDto(row, includeSensitive)
    if (
      includeSensitive &&
      !(await auditSensitive(orgId, actorId, row.id, "detail"))
    ) {
      dto = toEmployeeDto(row, false)
    }
    return ok({
      data: dto,
      msg: "Employee retrieved",
    })
  }

  /* ------------------------------------------------------------------ list */

  async function list(
    actorId: string,
    orgId: string,
    query: EmployeeOffsetListQuery
  ): Promise<Result<EmployeeOffsetListResponse, Code>> {
    if (!(await can(actorId, P.LIST, orgId))) return toFailure(forbidden())

    const resolved = await resolveScope(actorId, orgId)
    const { rows, total } = await repo.list(orgId, {
      status: query.status,
      departmentId: query.departmentId,
      branchId: query.branchId,
      search: query.search || undefined,
      page: query.page,
      pageSize: query.pageSize,
      scope: scopeFilter(resolved),
    })
    return ok({
      data: {
        items: rows.map(toEmployeeListItemDto),
        page: query.page,
        pageSize: query.pageSize,
        total,
      },
      msg: "Employees retrieved",
    })
  }

  /* ------------------------------------------------------------------ listOptions */

  async function listOptions(
    actorId: string,
    orgId: string,
    query: EmployeeOptionsQuery
  ): Promise<Result<OptionListResponse, Code>> {
    if (!(await can(actorId, P.LIST, orgId))) return toFailure(forbidden())

    const resolved = await resolveScope(actorId, orgId)
    const after = decodeCursor(query.cursor, EmployeeOptionCursorSchema)
    const rows = await repo.listOptions(orgId, {
      search: query.search,
      after,
      limit: query.limit + 1,
      scope: scopeFilter(resolved),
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
      msg: "Employee options retrieved",
    })
  }

  /* ------------------------------------------------------------------ update */

  async function update(
    actorId: string,
    orgId: string,
    id: string,
    input: UpdateEmployeeInput
  ): Promise<Result<EmployeeDto, Code>> {
    if (!(await can(actorId, P.UPDATE, orgId))) return toFailure(forbidden())
    const gate = await assertModuleEnabled(orgId)
    if (!gate.ok) return toFailure(gate)

    // D-EMP-6: unlike lead (LEAD-R7), `status` IS allowed here — it is
    // how activation/suspension happen. There is no raw-body sniffing:
    // TERMINATED and ON_LEAVE targets are refused by the transition
    // table below instead.
    const outcome = await repo.transaction(
      async (tx): Promise<Outcome<HrEmployee>> => {
        const current = await repo.findById(orgId, id, tx, { lock: true })
        if (!current) return notFound()
        const resolved = await resolveScope(actorId, orgId)
        if (!isVisible(current, resolved)) return notFound()

        // D-EMP-6/D-EMP-7: TERMINATED only via the terminate endpoint;
        // ON_LEAVE only via the leave module (#467); never back to DRAFT.
        if (input.status !== undefined && input.status !== current.status) {
          if (
            input.status === "TERMINATED" ||
            input.status === "ON_LEAVE" ||
            !canTransition(current.status as EmployeeStatus, input.status)
          ) {
            return stop(
              EmployeeErrorCode.HR_EMPLOYEE_INVALID_TRANSITION,
              "This status change is not allowed for the employee"
            )
          }
        }

        // SPEC §4 R5: a new manager must exist and must not cycle.
        if (input.managerId !== undefined && input.managerId !== null) {
          const manager = await repo.findById(orgId, input.managerId, tx)
          if (!manager) {
            return stop(
              EmployeeErrorCode.HR_EMPLOYEE_MANAGER_NOT_FOUND,
              "The manager could not be found in this organization"
            )
          }
          const cycle = await assertNoManagerCycle(
            orgId,
            id,
            input.managerId,
            tx
          )
          if (!cycle.ok) return cycle
        }

        // SPEC §4 R4: the member link must stay unique per organization.
        if (input.userId !== undefined && input.userId !== null) {
          const link = await assertUserNotLinked(orgId, input.userId, id)
          if (!link.ok) return link
        }

        // D-HR-2: a new vendor link must be an active VENDOR party.
        if (input.partyId !== undefined && input.partyId !== null) {
          const vendor = await assertActiveVendor(orgId, input.partyId)
          if (!vendor.ok) return vendor
        }

        const patch: EmployeePatch = {}
        if (input.firstNameEn !== undefined) patch.firstNameEn = input.firstNameEn
        if (input.lastNameEn !== undefined) patch.lastNameEn = input.lastNameEn
        if (input.firstNameAr !== undefined)
          patch.firstNameAr = input.firstNameAr
        if (input.lastNameAr !== undefined) patch.lastNameAr = input.lastNameAr
        if (input.nationalId !== undefined) patch.nationalId = input.nationalId
        if (input.birthDate !== undefined)
          patch.birthDate = input.birthDate
        if (input.hireDate !== undefined)
          patch.hireDate = input.hireDate
        if (input.departmentId !== undefined)
          patch.departmentId = input.departmentId
        if (input.positionId !== undefined) patch.positionId = input.positionId
        if (input.branchId !== undefined) patch.branchId = input.branchId
        if (input.managerId !== undefined) patch.managerId = input.managerId
        if (input.userId !== undefined) patch.userId = input.userId
        if (input.partyId !== undefined) patch.partyId = input.partyId
        if (
          input.status !== undefined &&
          input.status !== current.status
        ) {
          patch.status = input.status
        }

        // SPEC §4 R6: one job-history row per tracked change, in the
        // same transaction. Tracked: status, department, position,
        // manager. A same-value "change" writes no row. The effective
        // date is a YYYY-MM-DD string (date column, not a timestamp).
        const today = new Date().toISOString().slice(0, 10)
        const history: EmployeeJobHistoryValues[] = []
        const track = (
          field: string,
          previousValue: string | null,
          newValue: string | null
        ) => {
          if (previousValue !== newValue) {
            history.push({
              employeeId: id,
              field,
              previousValue,
              newValue,
              effectiveDate: today,
              reason: null,
            })
          }
        }
        if (patch.status !== undefined)
          track("status", current.status, patch.status)
        if (patch.departmentId !== undefined)
          track("departmentId", current.departmentId, patch.departmentId)
        if (patch.positionId !== undefined)
          track("positionId", current.positionId, patch.positionId)
        if (patch.managerId !== undefined)
          track("managerId", current.managerId, patch.managerId)

        const updated = await repo.update(orgId, id, patch, tx)
        if (!updated) return notFound()
        for (const row of history) {
          await repo.insertJobHistory(orgId, row, tx)
        }
        return { ok: true, value: updated }
      }
    )

    if (!outcome.ok) return toFailure(outcome)
    const includeSensitive = await canReadSensitive(actorId, orgId)
    let dto = toEmployeeDto(outcome.value, includeSensitive)
    // Audit metadata carries field names only — never values.
    await audit(orgId, actorId, EMPLOYEE_AUDIT_EVENTS.UPDATED, id, {
      changedFields: Object.keys(input).filter(
        (k) => input[k as keyof UpdateEmployeeInput] !== undefined
      ),
    })
    if (
      includeSensitive &&
      !(await auditSensitive(orgId, actorId, id, "update"))
    ) {
      dto = toEmployeeDto(outcome.value, false)
    }
    return ok({ data: dto, msg: "Employee updated" })
  }

  /* ------------------------------------------------------------------ delete */

  async function remove(
    actorId: string,
    orgId: string,
    id: string
  ): Promise<Result<DeleteEmployeeResponse, Code>> {
    if (!(await can(actorId, P.DELETE, orgId))) return toFailure(forbidden())
    const gate = await assertModuleEnabled(orgId)
    if (!gate.ok) return toFailure(gate)

    const outcome = await repo.transaction(
      async (tx): Promise<Outcome<{ id: string; status: EmployeeStatus }>> => {
        const current = await repo.findById(orgId, id, tx, { lock: true })
        if (!current) return notFound()
        const resolved = await resolveScope(actorId, orgId)
        if (!isVisible(current, resolved)) return notFound()

        // SPEC §5: delete only a DRAFT employee with no job history.
        const historyCount = await repo.countJobHistory(orgId, id, tx)
        if (
          !isDraftDeletable(current.status as EmployeeStatus, historyCount)
        ) {
          return stop(
            EmployeeErrorCode.HR_EMPLOYEE_DELETE_NOT_ALLOWED,
            "Only a draft employee with no job history can be deleted"
          )
        }

        const deleted = await repo.softDelete(orgId, id, tx)
        if (!deleted) return notFound()
        return {
          ok: true,
          value: { id, status: current.status as EmployeeStatus },
        }
      }
    )

    if (!outcome.ok) return toFailure(outcome)
    await audit(orgId, actorId, EMPLOYEE_AUDIT_EVENTS.DELETED, id, {
      from: outcome.value.status,
    })
    return ok({ data: { id }, msg: "Employee deleted" })
  }

  /* ------------------------------------------------------------------ terminate */

  async function terminate(
    actorId: string,
    orgId: string,
    id: string,
    input: TerminateEmployeeInput
  ): Promise<Result<EmployeeDto, Code>> {
    if (!(await can(actorId, P.TERMINATE, orgId))) return toFailure(forbidden())
    const gate = await assertModuleEnabled(orgId)
    if (!gate.ok) return toFailure(gate)

    // D-EMP-4: a non-empty reason is required.
    if (!hasTerminateReason(input.reason)) {
      return toFailure(
        stop(
          EmployeeErrorCode.HR_EMPLOYEE_TERMINATE_REASON_REQUIRED,
          "A reason is required to terminate an employee"
        )
      )
    }

    const outcome = await repo.transaction(
      async (tx): Promise<Outcome<{ dto: HrEmployee; from: EmployeeStatus }>> => {
        const current = await repo.findById(orgId, id, tx, { lock: true })
        if (!current) return notFound()
        const resolved = await resolveScope(actorId, orgId)
        if (!isVisible(current, resolved)) return notFound()
        // D-EMP-4: TERMINATED is terminal; a second terminate fails.
        if (current.status === "TERMINATED") {
          return stop(
            EmployeeErrorCode.HR_EMPLOYEE_ALREADY_TERMINATED,
            "This employee has already been terminated"
          )
        }
        // D-EMP-6: only ACTIVE or SUSPENDED can be terminated.
        if (!canTerminateFrom(current.status as EmployeeStatus)) {
          return stop(
            EmployeeErrorCode.HR_EMPLOYEE_INVALID_TRANSITION,
            "This employee cannot be terminated from its current status"
          )
        }
        // Termination sets status + termination date (SPEC R2). The
        // reason is NOT stored on the employee: hr_employees has no
        // reason column — it is recorded on the job-history row below.
        // Date columns are YYYY-MM-DD strings, never Date objects.
        const today = new Date().toISOString().slice(0, 10)
        const updated = await repo.update(
          orgId,
          id,
          {
            status: "TERMINATED",
            terminationDate: today,
          },
          tx
        )
        if (!updated) return notFound()
        // SPEC §4 R6: the status change writes a job-history row.
        await repo.insertJobHistory(
          orgId,
          {
            employeeId: id,
            field: "status",
            previousValue: current.status,
            newValue: "TERMINATED",
            effectiveDate: today,
            reason: input.reason.trim(),
          },
          tx
        )
        return {
          ok: true,
          value: { dto: updated, from: current.status as EmployeeStatus },
        }
      }
    )

    if (!outcome.ok) return toFailure(outcome)
    const includeSensitive = await canReadSensitive(actorId, orgId)
    let dto = toEmployeeDto(outcome.value.dto, includeSensitive)
    await audit(orgId, actorId, EMPLOYEE_AUDIT_EVENTS.TERMINATED, id, {
      from: outcome.value.from,
      to: "TERMINATED",
    })
    if (
      includeSensitive &&
      !(await auditSensitive(orgId, actorId, id, "terminate"))
    ) {
      dto = toEmployeeDto(outcome.value.dto, false)
    }
    return ok({ data: dto, msg: "Employee terminated" })
  }

  /* ------------------------------------------------------------------ canDisable */

  /**
   * Gate wiring (E12, FEATURES-SPEC §6 by analogy, SPEC §2): whether
   * `hr_core` may be disabled for this organization. Blockers as data:
   * - DRAFT employees (unresolved drafts, D4): count + link to fix.
   * - Dependent product modules still on: any of the 11 other HR
   *   modules enabled in the entitlement snapshot blocks disabling
   *   until it is switched off first.
   * - Pending approvals of this module: none exist in v1 (no approval
   *   flow on employee), so no blocker.
   * - Orphaned records: none expected — department/position/branch/
   *   party/user links are soft references (plain uuids, no FK), so
   *   disabling cannot orphan a row; no blocker.
   * Disabling never deletes data and never rewrites records (H11);
   * re-enabling restores the exact prior state. No permission check
   * here: this is called by the feature-switch machinery, which owns
   * the toggle permission (cf. `featureFactsProvider`).
   */
  async function canDisable(orgId: string): Promise<CanDisableResult> {
    const blockers: CanDisableBlocker[] = []

    const drafts = await repo.countDrafts(orgId)
    if (drafts > 0) {
      blockers.push({
        code: "HR_EMPLOYEE_HAS_DRAFTS",
        what: `${drafts} draft employee(s)`,
        howMany: drafts,
        link: "/hr/employees?status=DRAFT",
      })
    }

    const states = await deps.modules.getModuleStates(orgId)
    for (const key of HR_DEPENDENT_MODULES) {
      if (states[key] === "enabled") {
        blockers.push({
          code: "HR_EMPLOYEE_DEPENDENT_MODULE_ENABLED",
          what: `${key} is enabled`,
          howMany: 1,
          link: "/settings/modules",
        })
      }
    }

    return { allowed: blockers.length === 0, blockers }
  }

  return {
    create,
    get,
    list,
    listOptions,
    update,
    delete: remove,
    terminate,
    canDisable,
  }
}
