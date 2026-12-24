import { fail, ok, type Result } from "@avuny/utils"
import {
  LEAVE_LEDGER_AUDIT_EVENTS,
  LEAVE_POLICY_AUDIT_EVENTS,
  LEAVE_REQUEST_AUDIT_EVENTS,
  LEAVE_TYPE_AUDIT_EVENTS,
  LeaveErrorCode,
  type AdjustLeaveLedgerInput,
  type AdjustLeaveLedgerResponse,
  type CreateLeavePolicyInput,
  type CreateLeaveRequestInput,
  type CreateLeaveTypeInput,
  type DecideLeaveRequestInput,
  type DecideLeaveRequestResponse,
  type DeleteLeavePolicyResponse,
  type DeleteLeaveTypeResponse,
  type LeaveBalanceOffsetListQuery,
  type LeaveBalanceOffsetListResponse,
  type LeaveLedgerOffsetListQuery,
  type LeaveLedgerOffsetListResponse,
  type LeavePolicyDto,
  type LeavePolicyOffsetListQuery,
  type LeavePolicyOffsetListResponse,
  type LeaveRequestDto,
  type LeaveRequestOffsetListQuery,
  type LeaveRequestOffsetListResponse,
  type LeaveTypeDto,
  type LeaveTypeOffsetListQuery,
  type LeaveTypeOffsetListResponse,
  type PreviewLeaveDayCountInput,
  type PreviewLeaveDayCountResponse,
  type RunLeaveAccrualInput,
  type RunLeaveAccrualReason,
  type RunLeaveAccrualResponse,
  type UpdateLeavePolicyInput,
  type UpdateLeaveRequestInput,
  type UpdateLeaveTypeInput,
} from "@avuny/contracts/leave"
import {
  RoleErrorCode,
  SELF_SERVICE_PERMISSIONS,
  type ActivityLogAction,
  type PermissionKey,
  type ProductModuleKey,
} from "@avuny/contracts"
import type {
  HrLeaveLedger,
  HrLeavePolicy,
  HrLeaveRequest,
  HrLeaveType,
  Tx,
} from "@avuny/db"
import {
  toLeaveBalanceDto,
  toLeaveLedgerEntryDto,
  toLeavePolicyDto,
  toLeaveRequestDto,
  toLeaveTypeDto,
} from "./leave.mapper.js"
import { LEAVE_PERMISSIONS as P } from "./leave.permissions.js"
import {
  accrualIdempotencyKey,
  accrualPeriodRange,
  computeBalance,
  countLeaveDays,
  daysStringFromHalfUnits,
  isValidAccrualPeriod,
} from "./leave.rules.js"
import type {
  LeavePolicyPatch,
  LeaveRequestPatch,
  LeaveTypePatch,
} from "./leave.repository.js"
import type {
  CanDisableBlocker,
  CanDisableResult,
  LeaveScope,
  LeaveServiceDeps,
} from "./leave.types.js"

type Code = LeaveErrorCode | RoleErrorCode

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

/** Scope denial: the actor may not act on this employee's data. */
const scopeForbidden = (): Failure => ({
  ok: false as const,
  error: LeaveErrorCode.HR_LEAVE_REQUEST_FORBIDDEN,
  msg: "You do not have permission to perform this leave action",
})

const moduleDisabled = (code: LeaveErrorCode): Failure => ({
  ok: false as const,
  error: code,
  msg: "Leave is disabled for this organization",
})

const toFailure = (outcome: Failure) =>
  fail({ error: outcome.error, msg: outcome.msg })

/**
 * Product modules that depend on `hr_leave` (product-modules.ts):
 * `hr_payroll` hard-depends on it (dependsOn: hr_core, hr_attendance,
 * hr_leave). A `canDisable` blocker while payroll is enabled.
 * `hr_onboarding` only soft-depends on it (settlement), so it does
 * not block disabling — see the report.
 */
const HR_DEPENDENT_MODULES: readonly ProductModuleKey[] = ["hr_payroll"]

/** Accrual batch bounds (H10): one run processes at most this many employees. */
const ACCRUAL_DEFAULT_LIMIT = 100
const ACCRUAL_MAX_LIMIT = 500

/**
 * Leave service (HR 04, #467).
 *
 * Permission vs gate (D-EMP-5 pattern, repeated here — see the report):
 * the permission check runs FIRST, then the module gate, and only on
 * writes. Reads are not gated, so data stays readable while `hr_leave`
 * is disabled (H11). SPEC §7 says gate before permission; the
 * employee precedent (D-EMP-5) is permission first, and this service
 * follows the precedent so the HR services behave the same. The
 * deviation is flagged for Bot-001 in the PR body. The gate key is
 * `hr_leave` (not `hr_core`): each resource reports its own
 * `*_MODULE_DISABLED` code.
 *
 * Scope (D-EMP-8) — applied HERE, in the service; routes only check
 * the permission. `read_all:hr-leave-request` bypasses the resolver
 * (an HR role sees all); otherwise the resolver decides
 * "all" | "direct-reports" | "own". Single-row reads/writes fetch the
 * row first and answer 404 (or HR_LEAVE_REQUEST_FORBIDDEN for a write target)
 * when it is outside the actor's scope — existence is not leaked
 * across scopes. Leave types and policies are structural, not
 * personal: scope narrows nothing on their CRUD (org-structure
 * precedent).
 *
 * Days are INTEGER HALF-DAY UNITS everywhere (contracts,
 * LEAVE_HALF_UNITS_PER_DAY = 2; 1 = half a day, 2 = one day; D-LVE-5
 * resolved to integer half-units, never 0.5 floats). The DB stores
 * days as numeric(10, 2) strings; the mapper converts (halfUnits =
 * days * 2, exact at 2dp). DTO fields are `daysHalfUnits`,
 * `entitlementHalfUnits`, `quantityHalfUnits`, `balanceHalfUnits`,
 * `accruedHalfUnits`, `usedHalfUnits`.
 *
 * R1 — the balance is the SUM of the ledger, never a stored number:
 * accruedHalfUnits = ACCRUAL + CARRY_OVER + positive ADJUSTMENT,
 * usedHalfUnits = abs(USAGE + EXPIRY + negative ADJUSTMENT),
 * balanceHalfUnits = accrued - used (see `computeBalance` in
 * leave.rules.ts). Approving a request writes a USAGE row
 * (-daysHalfUnits); cancelling an approved request writes a
 * compensating ADJUSTMENT row (+daysHalfUnits). Every balance change
 * has a row (AC1).
 *
 * R2 — days are counted with the shared holiday / weekly-off function
 * (attendance R6, imported — never re-implemented): holidays win over
 * weekly-off days, both are skipped, in the organization time zone
 * (H3 / AC5). The weekly-off days come from the employee's shift in
 * force on the start date; with no shift assignment there are no
 * weekly-off days to skip (no default weekend is assumed — see the
 * report's open questions). The counted days are stored on the
 * request at create/update time, in half-day units.
 *
 * R3 — overlapping APPROVED requests for one employee are refused
 * (409), checked at submit and re-checked at approve. Drafts may
 * overlap; the overlap only bites when the request would become
 * approved.
 *
 * R4 — approval is by the manager chain (D-HR-7: manager then
 * optional HR, APPROVED 2026-12-01). The approver is the direct
 * manager: the employee row's `manager_id` resolves to a manager
 * employee row whose `user_id` must be the deciding actor. An
 * employee with no manager falls back to any actor holding
 * `approve:hr-leave-request` (the HR step). Nobody approves their
 * own request (H12) — `requestedBy === actorId` is refused first.
 * A REJECTED decision logs `hr_leave_request.updated` (D-LVE-8):
 * the registry has no `reject` action and no
 * `hr_leave_request.rejected` event, so the update action's event is
 * the valid one; APPROVED logs `hr_leave_request.approved`.
 *
 * R5 — approved leave marks attendance as excused leave for those
 * dates WITHOUT editing attendance records: at approval the service
 * reads the attendance records in the range (read-only) and names
 * them in the audit metadata, and `findApprovedRequestsInRange` is
 * the read path payroll and reports derive excused dates from. No
 * attendance row is ever written by this module.
 *
 * R6 — accrual runs as an idempotent job per employee and period
 * (H10, bounded batches): one ACCRUAL row per employee, type and
 * period, keyed by an idempotency key; a re-run creates no duplicates.
 * In v1 the job CREATES NO ROWS: no monthly accrual rate exists in
 * the contracts / DB surface — policies carry only the total
 * entitlement (`entitlementHalfUnits`) and types carry only an
 * `accrualRuleRef` naming a rule row that has no table in this PR —
 * so there is no rate to apply. The job still validates the period,
 * matches the in-force policies per employee (branch scope; grade-
 * and contract-type-scoped policies are skipped — the employee row
 * carries neither), and counts an employee/type as skipped when an
 * ACCRUAL row for the period already exists (D-LVE-6 guard) or when
 * no rate applies. Where the monthly rate lives is an open question
 * for Bot-001 / Khaled in the PR body; the rate plugs into
 * `runLeaveAccrual` without changing the route or the response.
 *
 * No accounting postings (D-HR-26: leave liability is report-only in
 * v1, no journal), no quota calls, no tax logic, no statutory figures
 * as active data (H2/H2a/H9, D-HR-8: statutory types stay DRAFT).
 * Every state change logs its event (H13); no sensitive values in
 * metadata (H7) — leave DTOs carry employee ids only.
 */
export function createLeaveService(deps: LeaveServiceDeps) {
  const repo = deps.repository

  const can = (actorId: string, action: PermissionKey, orgId: string) =>
    deps.permissions.check({ userId: actorId }, action, {
      resourceId: orgId,
      orgId,
    })

  /**
   * Submit / cancel run under create OR update (#1425): a self-service
   * member holding only `create:hr-leave-request` creates a DRAFT and
   * must be able to send it for a decision (or withdraw it), or the
   * approval path is unreachable. Visibility scope is still enforced
   * on the row, so create alone reaches only requests in scope.
   * Editing a draft stays update-only, and cancelling an APPROVED
   * request stays update-only too: it reverses someone else's
   * decision and refunds the balance, so `create` covers cancel
   * only for DRAFT / PENDING (agent-001 record, PR #1476).
   */
  const canSubmitOrCancelRequest = async (actorId: string, orgId: string) =>
    (await can(actorId, P.REQUEST_UPDATE, orgId)) ||
    (await can(actorId, P.REQUEST_CREATE, orgId))

  /**
   * #1837: the same own-row equality as #1401, for the rest of the
   * lifecycle (submit / cancel / clock-out). `request_change:hr-self`
   * satisfies those checks only when the target row's employeeId is
   * the actor's own linked employee row. Scope is never consulted,
   * so `request_change` plus `scope_all` still cannot act on
   * another employee's row, and a suppressed/unlinked row
   * (`employeeId: null`) never matches. No grant is widened.
   */
  const canActOnOwnRow = async (
    actorId: string,
    orgId: string,
    employeeId: string
  ): Promise<boolean> => {
    if (!(await can(actorId, SELF_SERVICE_PERMISSIONS.REQUEST_CHANGE, orgId)))
      return false
    const { employeeId: linkedId } = await deps.scope.resolve(actorId, orgId)
    return linkedId !== null && linkedId === employeeId
  }

  /**
   * #1401 option B: `request_change:hr-self` satisfies the create
   * check only when the target is the actor's own linked employee
   * row. The equality is load-bearing — scope is never consulted
   * here, so `request_change` plus `scope_all` still cannot create
   * on another employee's row. The linked row comes from the scope
   * resolver directly (not the effective scope, which nulls it
   * under `read_all:*`), and the resolver looks it up for "all"
   * actors too, so an admin also holding Employee is not refused
   * on their own row. No `create:*` grant is widened.
   */
  const canCreateForEmployee = async (
    actorId: string,
    orgId: string,
    employeeId: string,
    createKey: PermissionKey
  ): Promise<boolean> => {
    if (await can(actorId, createKey, orgId)) return true
    return canActOnOwnRow(actorId, orgId, employeeId)
  }

  /**
   * Service-level module gate (attendance precedent). Permission is
   * checked BEFORE the gate. Reads are not gated — only writes.
   */
  const assertModuleEnabled = async (
    orgId: string,
    code: LeaveErrorCode
  ): Promise<Outcome<true>> => {
    const states = await deps.modules.getModuleStates(orgId)
    if (states["hr_leave"] !== "enabled") return moduleDisabled(code)
    return { ok: true as const, value: true as const }
  }

  const audit = (
    orgId: string,
    actorId: string,
    action: ActivityLogAction,
    resourceId: string,
    metadata?: Record<string, unknown>
  ) => deps.activityLog.log({ orgId, actorId, action, resourceId, metadata })

  /** D-EMP-8 — resolve the actor's scope via the required resolver (#464). */
  const resolveScope = async (
    actorId: string,
    orgId: string
  ): Promise<{ scope: LeaveScope; employeeId: string | null }> => {
    return deps.scope.resolve(actorId, orgId)
  }

  /**
   * `read_all:hr-leave-request` bypasses the resolver: an actor
   * holding it always resolves to "all" for requests, ledger entries
   * and balances.
   */
  const resolveEffectiveScope = async (
    actorId: string,
    orgId: string
  ): Promise<{ scope: LeaveScope; employeeId: string | null }> => {
    if (await can(actorId, P.REQUEST_READ_ALL, orgId)) {
      return { scope: "all", employeeId: null }
    }
    return resolveScope(actorId, orgId)
  }

  /** D-EMP-8 — repository filter for a resolved scope ("all" → none). */
  const scopeEmployeeIds = async (
    orgId: string,
    resolved: { scope: LeaveScope; employeeId: string | null }
  ): Promise<string[] | undefined> => {
    if (resolved.scope === "all") return undefined
    // A scoped actor with no linked employee row sees nothing: the
    // zero UUID matches no row (never fall through to "all").
    if (!resolved.employeeId) return [ZERO_EMPLOYEE_ID]
    if (resolved.scope === "own") return [resolved.employeeId]
    const reports = await repo.findDirectReportIds(orgId, resolved.employeeId)
    return [resolved.employeeId, ...reports]
  }

  /** D-EMP-8 — single-employee visibility: out-of-scope rows are hidden. */
  const isEmployeeVisible = async (
    orgId: string,
    employeeId: string,
    resolved: { scope: LeaveScope; employeeId: string | null }
  ): Promise<boolean> => {
    if (resolved.scope === "all") return true
    if (!resolved.employeeId) return false
    if (employeeId === resolved.employeeId) return true
    if (resolved.scope !== "direct-reports") return false
    const employee = await repo.findEmployeeById(orgId, employeeId)
    if (!employee) return false
    return employee.managerId === resolved.employeeId
  }

  const isRequestVisible = (
    orgId: string,
    request: HrLeaveRequest,
    resolved: { scope: LeaveScope; employeeId: string | null }
  ): Promise<boolean> =>
    isEmployeeVisible(orgId, request.employeeId, resolved)

  /**
   * R2 — count the leave days for a range, in integer half-day units:
   * the shift in force on the start date gives the weekly-off days,
   * the holidays in range come from the ACTIVE calendars, and the
   * shared resolver decides each day (holiday wins over weekly-off).
   * With no shift assignment the employee has no weekly-off days to
   * skip.
   */
  const computeLeaveDays = async (
    orgId: string,
    employeeId: string,
    startDate: string,
    endDate: string,
    startHalfDay: boolean,
    endHalfDay: boolean,
    tx?: Tx
  ): Promise<{
    daysHalfUnits: number
    countedDates: string[]
    skippedDates: string[]
  }> => {
    const assignment = await repo.findAssignmentInForce(
      orgId,
      employeeId,
      startDate,
      tx
    )
    const shift = assignment
      ? await repo.findShiftById(orgId, assignment.shiftId, tx)
      : null
    const holidays = await repo.findHolidaysInRange(
      orgId,
      startDate,
      endDate,
      tx
    )
    return countLeaveDays({
      startDate,
      endDate,
      startHalfDay,
      endHalfDay,
      weeklyOffDays: shift?.weeklyOffDays ?? [],
      holidays,
    })
  }

  /** R1 — the balance for one employee and leave type (ledger sum). */
  const balanceFor = async (
    orgId: string,
    employeeId: string,
    leaveTypeId: string,
    tx?: Tx
  ): Promise<{
    balanceHalfUnits: number
    accruedHalfUnits: number
    usedHalfUnits: number
  }> => {
    const sums = await repo.sumLedgerHalfUnitsByKind(
      orgId,
      employeeId,
      leaveTypeId,
      tx
    )
    return computeBalance(sums)
  }

  /**
   * R4 — the user id of the employee's direct manager, or null when
   * the employee has no manager (or the manager row has no linked
   * user). The manager chain is the employee `manager_id` chain
   * (module 01 R5); no new chain is invented here.
   */
  const resolveApproverUserId = async (
    orgId: string,
    employeeId: string,
    tx?: Tx
  ): Promise<string | null> => {
    const employee = await repo.findEmployeeById(orgId, employeeId, tx)
    if (!employee || !employee.managerId) return null
    const manager = await repo.findEmployeeById(orgId, employee.managerId, tx)
    return manager?.userId ?? null
  }

  /* ------------------------------------------------------------------ leave type */

  async function createLeaveType(
    actorId: string,
    orgId: string,
    input: CreateLeaveTypeInput
  ): Promise<Result<LeaveTypeDto, Code>> {
    if (!(await can(actorId, P.TYPE_CREATE, orgId)))
      return toFailure(forbidden())
    const gate = await assertModuleEnabled(
      orgId,
      LeaveErrorCode.HR_LEAVE_TYPE_MODULE_DISABLED
    )
    if (!gate.ok) return toFailure(gate)

    const existing = await repo.findLeaveTypeByCode(orgId, input.code)
    if (existing) {
      return toFailure(
        stop(
          LeaveErrorCode.HR_LEAVE_TYPE_CODE_CONFLICT,
          "A leave type with this code already exists in this organization"
        )
      )
    }

    const row = await repo.insertLeaveType(orgId, {
      code: input.code,
      // New types start DRAFT (D-HR-8): the DB defaults the status
      // to DRAFT; the service states it explicitly.
      status: "DRAFT",
      nameEn: input.nameEn,
      nameAr: input.nameAr,
      paid: input.paid,
      requiresAttachment: input.requiresAttachment,
      maxConsecutiveDays: input.maxConsecutiveDays ?? null,
      accrualRuleRef: input.accrualRuleRef ?? null,
      carryOverRule: {
        mode: input.carryOverMode ?? "NONE",
        maxHalfUnits: input.carryOverMaxHalfUnits ?? undefined,
      },
      restriction: input.restriction
        ? {
            gender: input.restriction.gender,
            minTenureMonths: input.restriction.minTenureMonths,
            maxTenureMonths: input.restriction.maxTenureMonths,
          }
        : {},
    })
    const dto = toLeaveTypeDto(row)
    await audit(orgId, actorId, LEAVE_TYPE_AUDIT_EVENTS.CREATED, dto.id, {
      code: dto.code,
    })
    return ok({ data: dto, msg: "Leave type created" })
  }

  async function getLeaveType(
    actorId: string,
    orgId: string,
    id: string
  ): Promise<Result<LeaveTypeDto, Code>> {
    if (!(await can(actorId, P.TYPE_READ, orgId)))
      return toFailure(forbidden())
    const row = await repo.findLeaveTypeById(orgId, id)
    if (!row) {
      return toFailure(
        stop(LeaveErrorCode.HR_LEAVE_TYPE_NOT_FOUND, "Leave type not found")
      )
    }
    return ok({ data: toLeaveTypeDto(row), msg: "Leave type retrieved" })
  }

  async function listLeaveTypes(
    actorId: string,
    orgId: string,
    query: LeaveTypeOffsetListQuery
  ): Promise<Result<LeaveTypeOffsetListResponse, Code>> {
    if (!(await can(actorId, P.TYPE_LIST, orgId)))
      return toFailure(forbidden())
    const { rows, total } = await repo.listLeaveTypes(orgId, {
      status: query.status,
      search: query.search || undefined,
      page: query.page,
      pageSize: query.pageSize,
    })
    return ok({
      data: {
        items: rows.map(toLeaveTypeDto),
        page: query.page,
        pageSize: query.pageSize,
        total,
      },
      msg: "Leave types retrieved",
    })
  }

  async function updateLeaveType(
    actorId: string,
    orgId: string,
    id: string,
    input: UpdateLeaveTypeInput
  ): Promise<Result<LeaveTypeDto, Code>> {
    if (!(await can(actorId, P.TYPE_UPDATE, orgId)))
      return toFailure(forbidden())
    const gate = await assertModuleEnabled(
      orgId,
      LeaveErrorCode.HR_LEAVE_TYPE_MODULE_DISABLED
    )
    if (!gate.ok) return toFailure(gate)

    const outcome = await repo.transaction(
      async (tx): Promise<Outcome<HrLeaveType>> => {
        const current = await repo.findLeaveTypeById(orgId, id, tx, {
          lock: true,
        })
        if (!current) {
          return stop(
            LeaveErrorCode.HR_LEAVE_TYPE_NOT_FOUND,
            "Leave type not found"
          )
        }
        if (input.code !== undefined && input.code !== current.code) {
          const clash = await repo.findLeaveTypeByCode(orgId, input.code, tx)
          if (clash) {
            return stop(
              LeaveErrorCode.HR_LEAVE_TYPE_CODE_CONFLICT,
              "A leave type with this code already exists in this organization"
            )
          }
        }
        const patch: LeaveTypePatch = {}
        if (input.code !== undefined) patch.code = input.code
        if (input.nameEn !== undefined) patch.nameEn = input.nameEn
        if (input.nameAr !== undefined) patch.nameAr = input.nameAr
        if (input.paid !== undefined) patch.paid = input.paid
        if (input.requiresAttachment !== undefined)
          patch.requiresAttachment = input.requiresAttachment
        if (input.maxConsecutiveDays !== undefined)
          patch.maxConsecutiveDays = input.maxConsecutiveDays
        if (input.accrualRuleRef !== undefined)
          patch.accrualRuleRef = input.accrualRuleRef
        if (
          input.carryOverMode !== undefined ||
          input.carryOverMaxHalfUnits !== undefined
        ) {
          const stored = (current.carryOverRule ?? { mode: "NONE" }) as {
            mode: "NONE" | "CARRY_ALL" | "CARRY_UP_TO_DAYS"
            maxHalfUnits?: number
          }
          patch.carryOverRule = {
            mode: input.carryOverMode ?? stored.mode,
            maxHalfUnits:
              input.carryOverMaxHalfUnits !== undefined
                ? (input.carryOverMaxHalfUnits ?? undefined)
                : stored.maxHalfUnits,
          }
        }
        if (input.restriction !== undefined)
          patch.restriction =
            input.restriction === null
              ? {}
              : {
                  gender: input.restriction.gender,
                  minTenureMonths: input.restriction.minTenureMonths,
                  maxTenureMonths: input.restriction.maxTenureMonths,
                }
        if (input.status !== undefined) patch.status = input.status
        const updated = await repo.updateLeaveType(orgId, id, patch, tx)
        if (!updated) {
          return stop(
            LeaveErrorCode.HR_LEAVE_TYPE_NOT_FOUND,
            "Leave type not found"
          )
        }
        return { ok: true, value: updated }
      }
    )
    if (!outcome.ok) return toFailure(outcome)
    const dto = toLeaveTypeDto(outcome.value)
    await audit(orgId, actorId, LEAVE_TYPE_AUDIT_EVENTS.UPDATED, id, {
      changedFields: Object.keys(input).filter(
        (k) => input[k as keyof UpdateLeaveTypeInput] !== undefined
      ),
    })
    return ok({ data: dto, msg: "Leave type updated" })
  }

  async function deleteLeaveType(
    actorId: string,
    orgId: string,
    id: string
  ): Promise<Result<DeleteLeaveTypeResponse, Code>> {
    if (!(await can(actorId, P.TYPE_DELETE, orgId)))
      return toFailure(forbidden())
    const gate = await assertModuleEnabled(
      orgId,
      LeaveErrorCode.HR_LEAVE_TYPE_MODULE_DISABLED
    )
    if (!gate.ok) return toFailure(gate)

    const outcome = await repo.transaction(
      async (tx): Promise<Outcome<{ id: string }>> => {
        const current = await repo.findLeaveTypeById(orgId, id, tx, {
          lock: true,
        })
        if (!current) {
          return stop(
            LeaveErrorCode.HR_LEAVE_TYPE_NOT_FOUND,
            "Leave type not found"
          )
        }
        const inUse =
          (await repo.countLeavePoliciesForType(orgId, id, tx)) +
          (await repo.countLeaveRequestsForType(orgId, id, tx)) +
          (await repo.countLedgerEntriesForType(orgId, id, tx))
        if (inUse > 0) {
          return stop(
            LeaveErrorCode.HR_LEAVE_TYPE_REFERENCED,
            "This leave type is still used by policies, requests or ledger entries"
          )
        }
        const deleted = await repo.softDeleteLeaveType(orgId, id, tx)
        if (!deleted) {
          return stop(
            LeaveErrorCode.HR_LEAVE_TYPE_NOT_FOUND,
            "Leave type not found"
          )
        }
        return { ok: true, value: { id } }
      }
    )
    if (!outcome.ok) return toFailure(outcome)
    await audit(orgId, actorId, LEAVE_TYPE_AUDIT_EVENTS.DELETED, id, {})
    return ok({ data: { id }, msg: "Leave type deleted" })
  }

  /* ---------------------------------------------------------- leave policy */

  async function createLeavePolicy(
    actorId: string,
    orgId: string,
    input: CreateLeavePolicyInput
  ): Promise<Result<LeavePolicyDto, Code>> {
    if (!(await can(actorId, P.POLICY_CREATE, orgId)))
      return toFailure(forbidden())
    const gate = await assertModuleEnabled(
      orgId,
      LeaveErrorCode.HR_LEAVE_POLICY_MODULE_DISABLED
    )
    if (!gate.ok) return toFailure(gate)

    const type = await repo.findLeaveTypeById(orgId, input.leaveTypeId)
    if (!type) {
      return toFailure(
        stop(LeaveErrorCode.HR_LEAVE_TYPE_NOT_FOUND, "Leave type not found")
      )
    }
    // The schema already refines effectiveTo >= effectiveFrom; the
    // guard keeps the service safe when called without the route
    // layer (no dedicated code exists — the overlap code, attendance
    // precedent).
    if (
      input.effectiveTo !== null &&
      input.effectiveTo !== undefined &&
      input.effectiveTo < input.effectiveFrom
    ) {
      return toFailure(
        stop(
          LeaveErrorCode.HR_LEAVE_POLICY_OVERLAP,
          "Effective to must be on or after effective from"
        )
      )
    }
    const overlap = await repo.findOverlappingPolicy(
      orgId,
      input.leaveTypeId,
      input.gradeId ?? null,
      input.branchId ?? null,
      input.contractType ?? null,
      input.effectiveFrom,
      input.effectiveTo ?? null
    )
    if (overlap) {
      return toFailure(
        stop(
          LeaveErrorCode.HR_LEAVE_POLICY_OVERLAP,
          "A leave policy already covers this leave type and scope for these dates"
        )
      )
    }

    const row = await repo.insertLeavePolicy(orgId, {
      leaveTypeId: input.leaveTypeId,
      gradeId: input.gradeId ?? null,
      branchId: input.branchId ?? null,
      contractType: input.contractType ?? null,
      // Drizzle `numeric(10, 2)` takes a string; half-units convert
      // to days (halfUnits / 2, exact at 2dp), never a float (H2/H9).
      // Policies have no status column and no accrual-per-month or
      // carry-over columns in contracts: carry-over lives on the
      // leave type.
      entitlementDays: daysStringFromHalfUnits(input.entitlementHalfUnits),
      effectiveFrom: input.effectiveFrom,
      effectiveTo: input.effectiveTo ?? null,
    })
    const dto = toLeavePolicyDto(row)
    await audit(orgId, actorId, LEAVE_POLICY_AUDIT_EVENTS.CREATED, dto.id, {
      leaveTypeId: dto.leaveTypeId,
    })
    return ok({ data: dto, msg: "Leave policy created" })
  }

  async function getLeavePolicy(
    actorId: string,
    orgId: string,
    id: string
  ): Promise<Result<LeavePolicyDto, Code>> {
    if (!(await can(actorId, P.POLICY_READ, orgId)))
      return toFailure(forbidden())
    const row = await repo.findLeavePolicyById(orgId, id)
    if (!row) {
      return toFailure(
        stop(LeaveErrorCode.HR_LEAVE_POLICY_NOT_FOUND, "Leave policy not found")
      )
    }
    return ok({ data: toLeavePolicyDto(row), msg: "Leave policy retrieved" })
  }

  async function listLeavePolicies(
    actorId: string,
    orgId: string,
    query: LeavePolicyOffsetListQuery
  ): Promise<Result<LeavePolicyOffsetListResponse, Code>> {
    if (!(await can(actorId, P.POLICY_LIST, orgId)))
      return toFailure(forbidden())
    const { rows, total } = await repo.listLeavePolicies(orgId, {
      leaveTypeId: query.leaveTypeId,
      gradeId: query.gradeId,
      branchId: query.branchId,
      effectiveOn: query.effectiveOn,
      page: query.page,
      pageSize: query.pageSize,
    })
    return ok({
      data: {
        items: rows.map(toLeavePolicyDto),
        page: query.page,
        pageSize: query.pageSize,
        total,
      },
      msg: "Leave policies retrieved",
    })
  }

  async function updateLeavePolicy(
    actorId: string,
    orgId: string,
    id: string,
    input: UpdateLeavePolicyInput
  ): Promise<Result<LeavePolicyDto, Code>> {
    if (!(await can(actorId, P.POLICY_UPDATE, orgId)))
      return toFailure(forbidden())
    const gate = await assertModuleEnabled(
      orgId,
      LeaveErrorCode.HR_LEAVE_POLICY_MODULE_DISABLED
    )
    if (!gate.ok) return toFailure(gate)

    const outcome = await repo.transaction(
      async (tx): Promise<Outcome<HrLeavePolicy>> => {
        const current = await repo.findLeavePolicyById(orgId, id, tx, {
          lock: true,
        })
        if (!current) {
          return stop(
            LeaveErrorCode.HR_LEAVE_POLICY_NOT_FOUND,
            "Leave policy not found"
          )
        }
        // Policies have no leaveTypeId in the update schema: the type
        // never changes after creation.
        const mergedTypeId = current.leaveTypeId
        const mergedGradeId =
          input.gradeId !== undefined ? input.gradeId : current.gradeId
        const mergedBranchId =
          input.branchId !== undefined ? input.branchId : current.branchId
        const mergedContractType =
          input.contractType !== undefined
            ? input.contractType
            : current.contractType
        const mergedFrom = input.effectiveFrom ?? current.effectiveFrom
        const mergedTo =
          input.effectiveTo !== undefined
            ? input.effectiveTo
            : current.effectiveTo
        // No error code exists for an inverted effective range after a
        // patch; refuse it with the overlap code rather than storing
        // an inverted range (attendance precedent, flagged for Bot-001).
        if (mergedTo !== null && mergedTo < mergedFrom) {
          return stop(
            LeaveErrorCode.HR_LEAVE_POLICY_OVERLAP,
            "Effective to must be on or after effective from"
          )
        }
        const overlap = await repo.findOverlappingPolicy(
          orgId,
          mergedTypeId,
          mergedGradeId,
          mergedBranchId,
          mergedContractType,
          mergedFrom,
          mergedTo,
          id,
          tx
        )
        if (overlap) {
          return stop(
            LeaveErrorCode.HR_LEAVE_POLICY_OVERLAP,
            "A leave policy already covers this leave type and scope for these dates"
          )
        }
        const patch: LeavePolicyPatch = {}
        if (input.gradeId !== undefined) patch.gradeId = input.gradeId
        if (input.branchId !== undefined) patch.branchId = input.branchId
        if (input.contractType !== undefined)
          patch.contractType = input.contractType
        if (input.entitlementHalfUnits !== undefined)
          patch.entitlementDays = daysStringFromHalfUnits(
            input.entitlementHalfUnits
          )
        if (input.effectiveFrom !== undefined)
          patch.effectiveFrom = input.effectiveFrom
        if (input.effectiveTo !== undefined)
          patch.effectiveTo = input.effectiveTo
        const updated = await repo.updateLeavePolicy(orgId, id, patch, tx)
        if (!updated) {
          return stop(
            LeaveErrorCode.HR_LEAVE_POLICY_NOT_FOUND,
            "Leave policy not found"
          )
        }
        return { ok: true, value: updated }
      }
    )
    if (!outcome.ok) return toFailure(outcome)
    const dto = toLeavePolicyDto(outcome.value)
    await audit(orgId, actorId, LEAVE_POLICY_AUDIT_EVENTS.UPDATED, id, {
      changedFields: Object.keys(input).filter(
        (k) => input[k as keyof UpdateLeavePolicyInput] !== undefined
      ),
    })
    return ok({ data: dto, msg: "Leave policy updated" })
  }

  async function deleteLeavePolicy(
    actorId: string,
    orgId: string,
    id: string
  ): Promise<Result<DeleteLeavePolicyResponse, Code>> {
    if (!(await can(actorId, P.POLICY_DELETE, orgId)))
      return toFailure(forbidden())
    const gate = await assertModuleEnabled(
      orgId,
      LeaveErrorCode.HR_LEAVE_POLICY_MODULE_DISABLED
    )
    if (!gate.ok) return toFailure(gate)

    const current = await repo.findLeavePolicyById(orgId, id)
    if (!current) {
      return toFailure(
        stop(LeaveErrorCode.HR_LEAVE_POLICY_NOT_FOUND, "Leave policy not found")
      )
    }
    // Requests reference the leave type, not the policy, so deleting a
    // policy orphans nothing: past requests keep their stored days and
    // the ledger keeps its rows (H8/H11).
    const deleted = await repo.softDeleteLeavePolicy(orgId, id)
    if (!deleted) {
      return toFailure(
        stop(LeaveErrorCode.HR_LEAVE_POLICY_NOT_FOUND, "Leave policy not found")
      )
    }
    await audit(orgId, actorId, LEAVE_POLICY_AUDIT_EVENTS.DELETED, id, {})
    return ok({ data: { id }, msg: "Leave policy deleted" })
  }

  /* ---------------------------------------------------------- leave request */

  async function createLeaveRequest(
    actorId: string,
    orgId: string,
    input: CreateLeaveRequestInput
  ): Promise<Result<LeaveRequestDto, Code>> {
    if (
      !(await canCreateForEmployee(
        actorId,
        orgId,
        input.employeeId,
        P.REQUEST_CREATE
      ))
    )
      return toFailure(forbidden())
    const gate = await assertModuleEnabled(
      orgId,
      LeaveErrorCode.HR_LEAVE_REQUEST_MODULE_DISABLED
    )
    if (!gate.ok) return toFailure(gate)

    const employee = await repo.findEmployeeById(orgId, input.employeeId)
    if (!employee) {
      return toFailure(
        stop(
          LeaveErrorCode.HR_LEAVE_REQUEST_EMPLOYEE_NOT_FOUND,
          "Employee not found"
        )
      )
    }
    const resolved = await resolveEffectiveScope(actorId, orgId)
    if (!(await isEmployeeVisible(orgId, input.employeeId, resolved))) {
      return toFailure(scopeForbidden())
    }
    const type = await repo.findLeaveTypeById(orgId, input.leaveTypeId)
    if (!type) {
      return toFailure(
        stop(LeaveErrorCode.HR_LEAVE_TYPE_NOT_FOUND, "Leave type not found")
      )
    }

    // R2 — the counted days are stored on the request at create time,
    // in integer half-day units.
    const { daysHalfUnits } = await computeLeaveDays(
      orgId,
      input.employeeId,
      input.startDate,
      input.endDate,
      input.startHalfDay ?? false,
      input.endHalfDay ?? false
    )
    if (daysHalfUnits <= 0) {
      return toFailure(
        stop(
          LeaveErrorCode.HR_LEAVE_REQUEST_INVALID_DATE_RANGE,
          "This leave range contains no working days (weekly-off days and holidays are skipped)"
        )
      )
    }

    // R4 — the approver chain is stored on the row at creation: the
    // direct manager's user id, or an empty chain when the employee
    // has no manager (any approve-permission holder decides, D-HR-7).
    const approverUserId = await resolveApproverUserId(
      orgId,
      input.employeeId
    )
    const row = await repo.insertLeaveRequest(orgId, {
      employeeId: input.employeeId,
      leaveTypeId: input.leaveTypeId,
      startDate: input.startDate,
      endDate: input.endDate,
      halfDayStart: input.startHalfDay ?? false,
      halfDayEnd: input.endHalfDay ?? false,
      daysComputed: daysStringFromHalfUnits(daysHalfUnits),
      status: "DRAFT",
      requestedBy: actorId,
      approverChain:
        approverUserId === null
          ? []
          : [
              {
                step: 1,
                approverId: approverUserId,
                status: "PENDING",
                decidedAt: null,
                note: null,
              },
            ],
      reason: input.reason,
      decidedBy: null,
      decidedAt: null,
      decisionNote: null,
    })
    const dto = toLeaveRequestDto(row)
    await audit(orgId, actorId, LEAVE_REQUEST_AUDIT_EVENTS.CREATED, dto.id, {
      employeeId: dto.employeeId,
      leaveTypeId: dto.leaveTypeId,
      startDate: dto.startDate,
      endDate: dto.endDate,
      daysHalfUnits: dto.daysHalfUnits,
    })
    return ok({ data: dto, msg: "Leave request created" })
  }

  async function getLeaveRequest(
    actorId: string,
    orgId: string,
    id: string
  ): Promise<Result<LeaveRequestDto, Code>> {
    if (!(await can(actorId, P.REQUEST_READ, orgId)))
      return toFailure(forbidden())
    const resolved = await resolveEffectiveScope(actorId, orgId)
    const row = await repo.findLeaveRequestById(orgId, id)
    if (!row || !(await isRequestVisible(orgId, row, resolved))) {
      return toFailure(
        stop(
          LeaveErrorCode.HR_LEAVE_REQUEST_NOT_FOUND,
          "Leave request not found"
        )
      )
    }
    return ok({
      data: toLeaveRequestDto(row),
      msg: "Leave request retrieved",
    })
  }

  async function listLeaveRequests(
    actorId: string,
    orgId: string,
    query: LeaveRequestOffsetListQuery
  ): Promise<Result<LeaveRequestOffsetListResponse, Code>> {
    if (!(await can(actorId, P.REQUEST_LIST, orgId)))
      return toFailure(forbidden())
    const resolved = await resolveEffectiveScope(actorId, orgId)
    const employeeIds = await scopeEmployeeIds(orgId, resolved)
    const { rows, total } = await repo.listLeaveRequests(orgId, {
      employeeId: query.employeeId,
      employeeIds,
      leaveTypeId: query.leaveTypeId,
      status: query.status,
      startDateFrom: query.startDateFrom,
      startDateTo: query.startDateTo,
      page: query.page,
      pageSize: query.pageSize,
    })
    return ok({
      data: {
        items: rows.map(toLeaveRequestDto),
        page: query.page,
        pageSize: query.pageSize,
        total,
      },
      msg: "Leave requests retrieved",
    })
  }

  async function updateLeaveRequest(
    actorId: string,
    orgId: string,
    id: string,
    input: UpdateLeaveRequestInput
  ): Promise<Result<LeaveRequestDto, Code>> {
    if (!(await can(actorId, P.REQUEST_UPDATE, orgId)))
      return toFailure(forbidden())
    const gate = await assertModuleEnabled(
      orgId,
      LeaveErrorCode.HR_LEAVE_REQUEST_MODULE_DISABLED
    )
    if (!gate.ok) return toFailure(gate)

    const resolved = await resolveEffectiveScope(actorId, orgId)
    const outcome = await repo.transaction(
      async (tx): Promise<Outcome<HrLeaveRequest>> => {
        const current = await repo.findLeaveRequestById(orgId, id, tx, {
          lock: true,
        })
        if (!current) {
          return stop(
            LeaveErrorCode.HR_LEAVE_REQUEST_NOT_FOUND,
            "Leave request not found"
          )
        }
        if (!(await isRequestVisible(orgId, current, resolved))) {
          return scopeForbidden()
        }
        if (current.status !== "DRAFT") {
          return stop(
            LeaveErrorCode.HR_LEAVE_REQUEST_INVALID_STATE,
            "Only a draft leave request can be changed"
          )
        }
        if (
          input.leaveTypeId !== undefined &&
          input.leaveTypeId !== current.leaveTypeId
        ) {
          const type = await repo.findLeaveTypeById(
            orgId,
            input.leaveTypeId,
            tx
          )
          if (!type) {
            return stop(
              LeaveErrorCode.HR_LEAVE_TYPE_NOT_FOUND,
              "Leave type not found"
            )
          }
        }
        const mergedStart = input.startDate ?? current.startDate
        const mergedEnd = input.endDate ?? current.endDate
        const mergedHalfStart =
          input.startHalfDay ?? current.halfDayStart
        const mergedHalfEnd = input.endHalfDay ?? current.halfDayEnd
        const datesChanged =
          mergedStart !== current.startDate ||
          mergedEnd !== current.endDate ||
          mergedHalfStart !== current.halfDayStart ||
          mergedHalfEnd !== current.halfDayEnd
        let daysHalfUnits = 0
        if (datesChanged) {
          const counted = await computeLeaveDays(
            orgId,
            current.employeeId,
            mergedStart,
            mergedEnd,
            mergedHalfStart,
            mergedHalfEnd,
            tx
          )
          if (counted.daysHalfUnits <= 0) {
            return stop(
              LeaveErrorCode.HR_LEAVE_REQUEST_INVALID_DATE_RANGE,
              "This leave range contains no working days (weekly-off days and holidays are skipped)"
            )
          }
          daysHalfUnits = counted.daysHalfUnits
        }
        const patch: LeaveRequestPatch = {}
        if (input.leaveTypeId !== undefined)
          patch.leaveTypeId = input.leaveTypeId
        if (input.startDate !== undefined) patch.startDate = input.startDate
        if (input.endDate !== undefined) patch.endDate = input.endDate
        if (input.startHalfDay !== undefined)
          patch.halfDayStart = input.startHalfDay
        if (input.endHalfDay !== undefined)
          patch.halfDayEnd = input.endHalfDay
        if (datesChanged)
          patch.daysComputed = daysStringFromHalfUnits(daysHalfUnits)
        if (input.reason !== undefined) patch.reason = input.reason
        const updated = await repo.updateLeaveRequest(orgId, id, patch, tx)
        if (!updated) {
          return stop(
            LeaveErrorCode.HR_LEAVE_REQUEST_NOT_FOUND,
            "Leave request not found"
          )
        }
        return { ok: true, value: updated }
      }
    )
    if (!outcome.ok) return toFailure(outcome)
    const dto = toLeaveRequestDto(outcome.value)
    await audit(orgId, actorId, LEAVE_REQUEST_AUDIT_EVENTS.UPDATED, id, {
      changedFields: Object.keys(input).filter(
        (k) => input[k as keyof UpdateLeaveRequestInput] !== undefined
      ),
    })
    return ok({ data: dto, msg: "Leave request updated" })
  }

  async function submitLeaveRequest(
    actorId: string,
    orgId: string,
    id: string
  ): Promise<Result<LeaveRequestDto, Code>> {
    if (
      !(await canSubmitOrCancelRequest(actorId, orgId)) &&
      !(await can(actorId, SELF_SERVICE_PERMISSIONS.REQUEST_CHANGE, orgId))
    )
      return toFailure(forbidden())
    const gate = await assertModuleEnabled(
      orgId,
      LeaveErrorCode.HR_LEAVE_REQUEST_MODULE_DISABLED
    )
    if (!gate.ok) return toFailure(gate)

    const resolved = await resolveEffectiveScope(actorId, orgId)
    const outcome = await repo.transaction(
      async (tx): Promise<Outcome<HrLeaveRequest>> => {
        const current = await repo.findLeaveRequestById(orgId, id, tx, {
          lock: true,
        })
        if (!current) {
          return stop(
            LeaveErrorCode.HR_LEAVE_REQUEST_NOT_FOUND,
            "Leave request not found"
          )
        }
        if (!(await isRequestVisible(orgId, current, resolved))) {
          return scopeForbidden()
        }
        if (
          !(await canSubmitOrCancelRequest(actorId, orgId)) &&
          !(await canActOnOwnRow(actorId, orgId, current.employeeId))
        ) {
          return forbidden()
        }
        if (current.status !== "DRAFT") {
          return stop(
            LeaveErrorCode.HR_LEAVE_REQUEST_INVALID_STATE,
            "Only a draft leave request can be changed"
          )
        }
        // R3 — an overlapping APPROVED request refuses the submit.
        const overlap = await repo.findOverlappingApprovedRequest(
          orgId,
          current.employeeId,
          current.startDate,
          current.endDate,
          id,
          tx
        )
        if (overlap) {
          return stop(
            LeaveErrorCode.HR_LEAVE_REQUEST_OVERLAP,
            "This request overlaps an approved leave request for the employee"
          )
        }
        // AC2 — the balance must cover the request before it waits
        // for a decision (re-checked at approve: the balance may move).
        const balance = await balanceFor(
          orgId,
          current.employeeId,
          current.leaveTypeId,
          tx
        )
        const daysHalfUnits = toLeaveRequestDto(current).daysHalfUnits
        if (balance.balanceHalfUnits < daysHalfUnits) {
          return stop(
            LeaveErrorCode.HR_LEAVE_REQUEST_INSUFFICIENT_BALANCE,
            "The employee does not have enough leave balance for this request"
          )
        }
        const updated = await repo.updateLeaveRequest(
          orgId,
          id,
          { status: "PENDING" },
          tx
        )
        if (!updated) {
          return stop(
            LeaveErrorCode.HR_LEAVE_REQUEST_NOT_FOUND,
            "Leave request not found"
          )
        }
        return { ok: true, value: updated }
      }
    )
    if (!outcome.ok) return toFailure(outcome)
    const dto = toLeaveRequestDto(outcome.value)
    await audit(orgId, actorId, LEAVE_REQUEST_AUDIT_EVENTS.UPDATED, id, {
      status: "PENDING",
      daysHalfUnits: dto.daysHalfUnits,
    })
    return ok({ data: dto, msg: "Leave request submitted" })
  }

  async function decideLeaveRequest(
    actorId: string,
    orgId: string,
    requestId: string,
    input: DecideLeaveRequestInput
  ): Promise<Result<DecideLeaveRequestResponse, Code>> {
    if (!(await can(actorId, P.REQUEST_APPROVE, orgId)))
      return toFailure(forbidden())
    const gate = await assertModuleEnabled(
      orgId,
      LeaveErrorCode.HR_LEAVE_REQUEST_MODULE_DISABLED
    )
    if (!gate.ok) return toFailure(gate)

    const outcome = await repo.transaction(
      async (
        tx
      ): Promise<
        Outcome<{
          request: HrLeaveRequest
          usageEntry: HrLeaveLedger | null
        }>
      > => {
        const request = await repo.findLeaveRequestById(orgId, requestId, tx, {
          lock: true,
        })
        if (!request) {
          return stop(
            LeaveErrorCode.HR_LEAVE_REQUEST_NOT_FOUND,
            "Leave request not found"
          )
        }
        if (request.status === "APPROVED" || request.status === "REJECTED") {
          return stop(
            LeaveErrorCode.HR_LEAVE_REQUEST_ALREADY_DECIDED,
            "This leave request has already been decided"
          )
        }
        if (request.status !== "PENDING") {
          return stop(
            LeaveErrorCode.HR_LEAVE_REQUEST_INVALID_STATE,
            "This leave request is not waiting for a decision"
          )
        }
        // H12 — nobody approves their own request.
        if (request.requestedBy === actorId) {
          return stop(
            LeaveErrorCode.HR_LEAVE_REQUEST_SELF_APPROVAL,
            "You cannot approve your own leave request"
          )
        }
        // R4 — the direct manager decides. With no manager, any actor
        // holding the approve permission decides (the HR step, D-HR-7).
        const approverUserId = await resolveApproverUserId(
          orgId,
          request.employeeId,
          tx
        )
        if (approverUserId !== null && approverUserId !== actorId) {
          return stop(
            LeaveErrorCode.HR_LEAVE_REQUEST_FORBIDDEN,
            "Only the employee's manager can decide this leave request"
          )
        }
        const decidedAt = new Date()
        const decidedDaysHalfUnits = toLeaveRequestDto(request).daysHalfUnits
        const patch: LeaveRequestPatch = {
          status: input.decision,
          decidedBy: actorId,
          decidedAt,
          decisionNote: input.note ?? null,
        }
        const decided = await repo.updateLeaveRequest(
          orgId,
          requestId,
          patch,
          tx
        )
        if (!decided) {
          return stop(
            LeaveErrorCode.HR_LEAVE_REQUEST_NOT_FOUND,
            "Leave request not found"
          )
        }
        if (input.decision === "REJECTED") {
          // Rejecting writes no ledger row (R1): the balance never moved.
          return { ok: true, value: { request: decided, usageEntry: null } }
        }
        // R3 — re-check the overlap inside the decision transaction:
        // another approval may have landed while this one waited.
        const overlap = await repo.findOverlappingApprovedRequest(
          orgId,
          request.employeeId,
          request.startDate,
          request.endDate,
          requestId,
          tx
        )
        if (overlap) {
          return stop(
            LeaveErrorCode.HR_LEAVE_REQUEST_OVERLAP,
            "This request overlaps an approved leave request for the employee"
          )
        }
        // AC2 — re-check the balance: it may have moved since submit.
        const balance = await balanceFor(
          orgId,
          request.employeeId,
          request.leaveTypeId,
          tx
        )
        if (balance.balanceHalfUnits < decidedDaysHalfUnits) {
          return stop(
            LeaveErrorCode.HR_LEAVE_REQUEST_INSUFFICIENT_BALANCE,
            "The employee does not have enough leave balance for this request"
          )
        }
        // R1 — approval consumes the balance with a USAGE row. The
        // row is append-only; the balance is the ledger sum.
        const usageEntry = await repo.insertLedgerEntry(orgId, {
          employeeId: request.employeeId,
          leaveTypeId: request.leaveTypeId,
          kind: "USAGE",
          days: daysStringFromHalfUnits(-decidedDaysHalfUnits),
          effectiveDate: request.startDate,
          period: null,
          requestId: request.id,
          reason: "Approved leave request",
          idempotencyKey: null,
        }, tx)
        return { ok: true, value: { request: decided, usageEntry } }
      }
    )
    if (!outcome.ok) return toFailure(outcome)
    const { request, usageEntry } = outcome.value
    const dto = toLeaveRequestDto(request)
    if (input.decision === "APPROVED") {
      // R5 — read the attendance records in the range (read-only) and
      // name them in the audit trail: these are the dates the approval
      // excuses. No attendance row is written.
      const counted = await computeLeaveDays(
        orgId,
        request.employeeId,
        request.startDate,
        request.endDate,
        request.halfDayStart,
        request.halfDayEnd
      )
      const attendanceRecords = await repo.findAttendanceRecordsInRange(
        orgId,
        request.employeeId,
        request.startDate,
        request.endDate
      )
      await audit(
        orgId,
        actorId,
        LEAVE_REQUEST_AUDIT_EVENTS.APPROVED,
        request.id,
        {
          employeeId: request.employeeId,
          leaveTypeId: request.leaveTypeId,
          startDate: request.startDate,
          endDate: request.endDate,
          daysHalfUnits: dto.daysHalfUnits,
          ledgerEntryId: usageEntry?.id ?? null,
          excusedDates: counted.countedDates,
          attendanceRecordIds: attendanceRecords.map((r) => r.id),
        }
      )
      return ok({
        data: { request: dto, excusedDates: counted.countedDates },
        msg: "Leave request approved",
      })
    }
    // D-LVE-8 — a REJECTED decision logs `hr_leave_request.updated`:
    // the registry has no `reject` action and no
    // `hr_leave_request.rejected` event, so the update action's event
    // is the valid ActivityLogAction for a rejection.
    await audit(
      orgId,
      actorId,
      LEAVE_REQUEST_AUDIT_EVENTS.UPDATED,
      request.id,
      { decision: "REJECTED" }
    )
    return ok({
      data: { request: dto, excusedDates: [] },
      msg: "Leave request rejected",
    })
  }

  async function cancelLeaveRequest(
    actorId: string,
    orgId: string,
    id: string
  ): Promise<Result<LeaveRequestDto, Code>> {
    if (
      !(await canSubmitOrCancelRequest(actorId, orgId)) &&
      !(await can(actorId, SELF_SERVICE_PERMISSIONS.REQUEST_CHANGE, orgId))
    )
      return toFailure(forbidden())
    const gate = await assertModuleEnabled(
      orgId,
      LeaveErrorCode.HR_LEAVE_REQUEST_MODULE_DISABLED
    )
    if (!gate.ok) return toFailure(gate)

    const resolved = await resolveEffectiveScope(actorId, orgId)
    const outcome = await repo.transaction(
      async (
        tx
      ): Promise<Outcome<{ request: HrLeaveRequest; refunded: boolean }>> => {
        const current = await repo.findLeaveRequestById(orgId, id, tx, {
          lock: true,
        })
        if (!current) {
          return stop(
            LeaveErrorCode.HR_LEAVE_REQUEST_NOT_FOUND,
            "Leave request not found"
          )
        }
        if (!(await isRequestVisible(orgId, current, resolved))) {
          return scopeForbidden()
        }
        if (
          !(await canSubmitOrCancelRequest(actorId, orgId)) &&
          !(await canActOnOwnRow(actorId, orgId, current.employeeId))
        ) {
          return forbidden()
        }
        if (
          current.status !== "DRAFT" &&
          current.status !== "PENDING" &&
          current.status !== "APPROVED"
        ) {
          return stop(
            LeaveErrorCode.HR_LEAVE_REQUEST_INVALID_STATE,
            "This leave request can no longer be cancelled"
          )
        }
        const wasApproved = current.status === "APPROVED"
        if (
          wasApproved &&
          !(await can(actorId, P.REQUEST_UPDATE, orgId))
        ) {
          return forbidden()
        }
        if (wasApproved) {
          // R1 — cancelling an approved request refunds the balance
          // with a compensating ADJUSTMENT row (append-only, H8).
          // The original USAGE row stays: history is never rewritten.
          const daysHalfUnits = toLeaveRequestDto(current).daysHalfUnits
          await repo.insertLedgerEntry(orgId, {
            employeeId: current.employeeId,
            leaveTypeId: current.leaveTypeId,
            kind: "ADJUSTMENT",
            days: daysStringFromHalfUnits(daysHalfUnits),
            effectiveDate: current.startDate,
            period: null,
            requestId: current.id,
            reason: "Cancellation of approved leave request",
            idempotencyKey: null,
          }, tx)
        }
        const updated = await repo.updateLeaveRequest(
          orgId,
          id,
          { status: "CANCELLED" },
          tx
        )
        if (!updated) {
          return stop(
            LeaveErrorCode.HR_LEAVE_REQUEST_NOT_FOUND,
            "Leave request not found"
          )
        }
        return { ok: true, value: { request: updated, refunded: wasApproved } }
      }
    )
    if (!outcome.ok) return toFailure(outcome)
    const dto = toLeaveRequestDto(outcome.value.request)
    await audit(orgId, actorId, LEAVE_REQUEST_AUDIT_EVENTS.UPDATED, id, {
      status: "CANCELLED",
      refunded: outcome.value.refunded,
    })
    return ok({ data: dto, msg: "Leave request cancelled" })
  }

  /* ---------------------------------------------------------- leave ledger */

  async function listLeaveLedger(
    actorId: string,
    orgId: string,
    query: LeaveLedgerOffsetListQuery
  ): Promise<Result<LeaveLedgerOffsetListResponse, Code>> {
    if (!(await can(actorId, P.LEDGER_LIST, orgId)))
      return toFailure(forbidden())
    const resolved = await resolveEffectiveScope(actorId, orgId)
    const employeeIds = await scopeEmployeeIds(orgId, resolved)
    const { rows, total } = await repo.listLedgerEntries(orgId, {
      employeeId: query.employeeId,
      employeeIds,
      leaveTypeId: query.leaveTypeId,
      entryType: query.entryType,
      effectiveFrom: query.effectiveFrom,
      effectiveTo: query.effectiveTo,
      page: query.page,
      pageSize: query.pageSize,
    })
    return ok({
      data: {
        items: rows.map(toLeaveLedgerEntryDto),
        page: query.page,
        pageSize: query.pageSize,
        total,
      },
      msg: "Leave ledger entries retrieved",
    })
  }

  async function adjustLeaveLedger(
    actorId: string,
    orgId: string,
    input: AdjustLeaveLedgerInput
  ): Promise<Result<AdjustLeaveLedgerResponse, Code>> {
    if (!(await can(actorId, P.LEDGER_ADJUST, orgId)))
      return toFailure(forbidden())
    const gate = await assertModuleEnabled(
      orgId,
      LeaveErrorCode.HR_LEAVE_LEDGER_MODULE_DISABLED
    )
    if (!gate.ok) return toFailure(gate)

    const employee = await repo.findEmployeeById(orgId, input.employeeId)
    if (!employee) {
      return toFailure(
        stop(
          LeaveErrorCode.HR_LEAVE_REQUEST_EMPLOYEE_NOT_FOUND,
          "Employee not found"
        )
      )
    }
    const resolved = await resolveEffectiveScope(actorId, orgId)
    if (!(await isEmployeeVisible(orgId, input.employeeId, resolved))) {
      return toFailure(scopeForbidden())
    }
    const type = await repo.findLeaveTypeById(orgId, input.leaveTypeId)
    if (!type) {
      return toFailure(
        stop(LeaveErrorCode.HR_LEAVE_TYPE_NOT_FOUND, "Leave type not found")
      )
    }
    // The schema already refines quantityHalfUnits != 0; the guard
    // keeps the service safe when called without the route layer.
    if (input.quantityHalfUnits === 0) {
      return toFailure(
        stop(
          LeaveErrorCode.HR_LEAVE_LEDGER_INVALID_ADJUSTMENT,
          "A ledger adjustment must move the balance"
        )
      )
    }
    if (input.idempotencyKey) {
      const existing = await repo.findLedgerByIdempotencyKey(
        orgId,
        input.idempotencyKey
      )
      if (existing) {
        return toFailure(
          stop(
            LeaveErrorCode.HR_LEAVE_LEDGER_ACCRUAL_DUPLICATE,
            "This accrual has already been recorded for this employee and period"
          )
        )
      }
    }

    const row = await repo.insertLedgerEntry(orgId, {
      employeeId: input.employeeId,
      leaveTypeId: input.leaveTypeId,
      kind: input.entryType,
      days: daysStringFromHalfUnits(input.quantityHalfUnits),
      effectiveDate: input.effectiveDate,
      period: null,
      requestId: null,
      reason: input.reason,
      idempotencyKey: input.idempotencyKey ?? null,
    })
    const balance = await balanceFor(orgId, input.employeeId, input.leaveTypeId)
    await audit(orgId, actorId, LEAVE_LEDGER_AUDIT_EVENTS.ADJUSTED, row.id, {
      employeeId: input.employeeId,
      leaveTypeId: input.leaveTypeId,
      quantityHalfUnits: input.quantityHalfUnits,
    })
    return ok({
      data: {
        entry: toLeaveLedgerEntryDto(row),
        balanceHalfUnits: balance.balanceHalfUnits,
      },
      msg: "Leave ledger adjusted",
    })
  }

  async function listLeaveBalances(
    actorId: string,
    orgId: string,
    query: LeaveBalanceOffsetListQuery
  ): Promise<Result<LeaveBalanceOffsetListResponse, Code>> {
    if (!(await can(actorId, P.LEDGER_LIST, orgId)))
      return toFailure(forbidden())
    const resolved = await resolveEffectiveScope(actorId, orgId)
    // A scoped actor asking for another employee's balance gets an
    // empty page, never a 403 that leaks whether the row exists.
    if (!(await isEmployeeVisible(orgId, query.employeeId, resolved))) {
      return ok({
        data: { items: [], page: query.page, pageSize: query.pageSize, total: 0 },
        msg: "Leave balances retrieved",
      })
    }
    // Balances are computed per ACTIVE leave type (R1): a type with
    // no ledger rows yet reports a zero balance.
    const asOfDate = new Date().toISOString().slice(0, 10)
    const { rows: types, total } = await repo.listLeaveTypes(orgId, {
      status: "ACTIVE",
      page: query.page,
      pageSize: query.pageSize,
    })
    const scopedTypes = query.leaveTypeId
      ? types.filter((t) => t.id === query.leaveTypeId)
      : types
    const items = []
    for (const type of scopedTypes) {
      const balance = await balanceFor(orgId, query.employeeId, type.id)
      items.push(
        toLeaveBalanceDto({
          employeeId: query.employeeId,
          leaveTypeId: type.id,
          ...balance,
          asOfDate,
        })
      )
    }
    return ok({
      data: {
        items,
        page: query.page,
        pageSize: query.pageSize,
        // `total` counts types; a leaveTypeId filter narrows the page.
        total: query.leaveTypeId ? items.length : total,
      },
      msg: "Leave balances retrieved",
    })
  }

  /**
   * R6 — run the accrual job for one period. Bounded (H10): at most
   * `limit` employees per call. Idempotent: the idempotency key is
   * one row per employee, type and period, so a re-run creates no
   * duplicates (AC4, D-LVE-6).
   *
   * v1 LIMIT (open question in the PR body): the job creates NO
   * accrual rows, because no monthly accrual rate exists in the
   * contracts / DB surface — policies carry only the total
   * entitlement and types carry only an `accrualRuleRef` naming a
   * rule row that has no table in this PR. The job still validates
   * the period, matches the in-force policies per employee (branch
   * scope; grade- and contract-type-scoped policies are skipped in
   * v1 — the employee row carries neither), and counts an
   * employee/type as skipped when an ACCRUAL row for the period
   * already exists or when no rate applies. The monthly rate plugs
   * into the loop below without changing the route or the response.
   *
   * #1571: the response now carries a per-employee `reasons` tally, so a
   * run that credits nothing says why instead of returning a success
   * shape that looks like work was done. Every count is per employee —
   * `skipped` is the sum of the tally — so the counters are comparable
   * and an employee with no applicable policy is reported rather than
   * counted as a clean run.
   */
  async function runLeaveAccrual(
    actorId: string,
    orgId: string,
    input: RunLeaveAccrualInput
  ): Promise<Result<RunLeaveAccrualResponse, Code>> {
    if (!(await can(actorId, P.LEDGER_ADJUST, orgId)))
      return toFailure(forbidden())
    const gate = await assertModuleEnabled(
      orgId,
      LeaveErrorCode.HR_LEAVE_LEDGER_MODULE_DISABLED
    )
    if (!gate.ok) return toFailure(gate)

    if (!isValidAccrualPeriod(input.period)) {
      return toFailure(
        stop(
          LeaveErrorCode.HR_LEAVE_ACCRUAL_INVALID_PERIOD,
          "The accrual period must be YYYY-MM"
        )
      )
    }
    const limit = Math.min(
      input.limit ?? ACCRUAL_DEFAULT_LIMIT,
      ACCRUAL_MAX_LIMIT
    )
    const { start, end } = accrualPeriodRange(input.period)
    const employeeIds = input.employeeIds
      ? input.employeeIds.slice(0, limit)
      : await repo.listActiveEmployeeIds(orgId, { limit })
    const policies = await repo.findActivePoliciesInForce(orgId, start, end)

    let processed = 0
    // v1 creates no accrual rows (see the header above): `created`
    // stays 0 until a monthly rate source exists.
    const created = 0
    // #1571: the run has to say why nothing was credited, and in one
    // unit. Every tally below is per employee, so `skipped` is the sum
    // of these counts and can never exceed `processed`.
    const reasons = new Map<RunLeaveAccrualReason, number>()
    const tally = (reason: RunLeaveAccrualReason) => {
      reasons.set(reason, (reasons.get(reason) ?? 0) + 1)
    }
    for (const employeeId of employeeIds) {
      processed += 1
      const employee = await repo.findEmployeeById(orgId, employeeId)
      if (!employee) {
        tally("EMPLOYEE_NOT_FOUND")
        continue
      }
      // One policy per type: a branch-scoped policy beats an org-wide
      // one; among equals the latest effective_from wins.
      const byType = new Map<string, HrLeavePolicy>()
      let sawUnsupportedScope = false
      for (const policy of policies) {
        if (policy.branchId !== null && policy.branchId !== employee.branchId) {
          continue
        }
        // v1: grade- and contract-type-scoped policies cannot be
        // matched — the employee row carries neither (see the report).
        if (policy.gradeId !== null || policy.contractType !== null) {
          sawUnsupportedScope = true
          continue
        }
        const current = byType.get(policy.leaveTypeId)
        if (
          !current ||
          (current.branchId === null && policy.branchId !== null) ||
          (current.branchId === policy.branchId &&
            policy.effectiveFrom > current.effectiveFrom)
        ) {
          byType.set(policy.leaveTypeId, policy)
        }
      }
      if (byType.size === 0) {
        // A policy exists for this employee's org but none of them can
        // apply to them. That is a different fact from "this tenant has
        // no policy at all", and the run used to report both as a clean
        // run with nothing to do.
        tally(
          sawUnsupportedScope
            ? "POLICY_SCOPE_UNSUPPORTED"
            : "NO_MATCHING_POLICY"
        )
        continue
      }
      // D-LVE-6: a re-run never duplicates an accrual row. If any
      // matched type still has no row for the period, the run had work
      // to do and could not do it — that is the v1 scaffold, reported as
      // such rather than as "already accrued".
      let allAlreadyAccrued = true
      for (const policy of byType.values()) {
        const key = accrualIdempotencyKey({
          orgId,
          employeeId,
          leaveTypeId: policy.leaveTypeId,
          period: input.period,
        })
        const existing = await repo.findLedgerByIdempotencyKey(orgId, key)
        if (!existing) {
          allAlreadyAccrued = false
          break
        }
      }
      // v1: no monthly accrual rate exists (see the header above), so no
      // ACCRUAL row is created for this employee/type/period.
      tally(
        allAlreadyAccrued ? "ALREADY_ACCRUED" : "NO_ACCRUAL_RATE_CONFIGURED"
      )
    }
    const reasonTally = [...reasons.entries()]
      .map(([reason, count]) => ({ reason, count }))
      .sort((a, b) => b.count - a.count || a.reason.localeCompare(b.reason))
    const skipped = reasonTally.reduce((sum, entry) => sum + entry.count, 0)
    return ok({
      data: {
        period: input.period,
        processed,
        created,
        skipped,
        reasons: reasonTally,
      },
      msg: "Leave accrual run complete",
    })
  }

  /**
   * Day-count preview for the request form: a read-only computation,
   * no row is written and no module gate applies (the route requires
   * the `read` permission on hr_leave_request). The server counts the
   * working days with the shared holiday / weekly-off function
   * (attendance R6); the web never counts days itself.
   */
  async function previewLeaveDayCount(
    actorId: string,
    orgId: string,
    input: PreviewLeaveDayCountInput
  ): Promise<Result<PreviewLeaveDayCountResponse, Code>> {
    if (!(await can(actorId, P.REQUEST_READ, orgId)))
      return toFailure(forbidden())
    const employee = await repo.findEmployeeById(orgId, input.employeeId)
    if (!employee) {
      return toFailure(
        stop(
          LeaveErrorCode.HR_LEAVE_REQUEST_EMPLOYEE_NOT_FOUND,
          "Employee not found"
        )
      )
    }
    const type = await repo.findLeaveTypeById(orgId, input.leaveTypeId)
    if (!type) {
      return toFailure(
        stop(LeaveErrorCode.HR_LEAVE_TYPE_NOT_FOUND, "Leave type not found")
      )
    }
    const { daysHalfUnits, countedDates } = await computeLeaveDays(
      orgId,
      input.employeeId,
      input.startDate,
      input.endDate,
      input.startHalfDay ?? false,
      input.endHalfDay ?? false
    )
    return ok({
      data: { daysHalfUnits, workingDates: countedDates },
      msg: "Leave day count previewed",
    })
  }

  /* ------------------------------------------------------------------ canDisable */

  /**
   * Gate wiring (FEATURES-SPEC §6 by analogy, SPEC §2): whether
   * `hr_leave` may be disabled for this organization. Blockers as
   * data:
   * - DRAFT requests: count + link to fix.
   * - PENDING approvals: count + link to fix.
   * - Dependent product modules still on: `hr_payroll` hard-depends
   *   on `hr_leave`; disabling while it is enabled is refused with
   *   the dependent named. `hr_onboarding` only soft-depends on it
   *   (settlement), so it does not block.
   * - Orphaned records: none expected — employee/type links are soft
   *   references (plain uuids, no FK), so disabling cannot orphan a
   *   row; no blocker.
   * Disabling never deletes data and never rewrites records (H11);
   * re-enabling restores the exact prior state. No permission check
   * here: this is called by the feature-switch machinery, which owns
   * the toggle permission (attendance precedent).
   */
  async function canDisable(orgId: string): Promise<CanDisableResult> {
    const blockers: CanDisableBlocker[] = []

    const drafts = await repo.countDraftRequests(orgId)
    if (drafts > 0) {
      blockers.push({
        code: "HR_LEAVE_HAS_DRAFT_REQUESTS",
        what: `${drafts} draft leave request(s)`,
        howMany: drafts,
        link: "/hr/leave?status=DRAFT",
      })
    }

    const pending = await repo.countPendingRequests(orgId)
    if (pending > 0) {
      blockers.push({
        code: "HR_LEAVE_HAS_PENDING_REQUESTS",
        what: `${pending} pending leave request(s)`,
        howMany: pending,
        link: "/hr/leave?status=PENDING",
      })
    }

    const states = await deps.modules.getModuleStates(orgId)
    for (const key of HR_DEPENDENT_MODULES) {
      if (states[key] === "enabled") {
        blockers.push({
          code: "HR_LEAVE_DEPENDENT_MODULE_ENABLED",
          what: `${key} is enabled`,
          howMany: 1,
          link: "/settings/modules",
        })
      }
    }

    return { allowed: blockers.length === 0, blockers }
  }

  return {
    createLeaveType,
    getLeaveType,
    listLeaveTypes,
    updateLeaveType,
    deleteLeaveType,
    createLeavePolicy,
    getLeavePolicy,
    listLeavePolicies,
    updateLeavePolicy,
    deleteLeavePolicy,
    createLeaveRequest,
    getLeaveRequest,
    listLeaveRequests,
    updateLeaveRequest,
    submitLeaveRequest,
    decideLeaveRequest,
    cancelLeaveRequest,
    previewLeaveDayCount,
    listLeaveLedger,
    adjustLeaveLedger,
    listLeaveBalances,
    runLeaveAccrual,
    canDisable,
  }
}
