import { fail, ok, type Fail, type Result } from "@avuny/utils"
import {
  SELF_SERVICE_AUDIT_EVENTS,
  SelfServiceErrorCode,
  type CreateProfileChangeRequestInput,
  type DecideProfileChangeRequestInput,
  type DecideProfileChangeRequestResponse,
  type MeAttendanceSectionDto,
  type MeExpensesSectionDto,
  type MeHomeDto,
  type MeLeaveSectionDto,
  type MeProfileDto,
  type ProfileChangeRequestDto,
  type ProfileChangeRequestOffsetListQuery,
  type ProfileChangeRequestOffsetListResponse,
} from "@avuny/contracts/self-service"
import {
  type CreateLeaveRequestInput,
  type LeaveBalanceOffsetListQuery,
  type LeaveRequestDto,
  type LeaveRequestOffsetListQuery,
} from "@avuny/contracts/leave"
import {
  AttendanceErrorCode,
  type AttendanceRecordDto,
  type AttendanceRecordOffsetListQuery,
  type ClockInInput,
  type ClockOutInput,
} from "@avuny/contracts/attendance"
import {
  type ExpenseClaimOffsetListQuery,
  type ExpenseEmployeeBalanceQuery,
} from "@avuny/contracts/expenses"
import {
  RoleErrorCode,
  type ActivityLogAction,
  type PermissionKey,
  type ProductModuleKey,
} from "@avuny/contracts"
import { EMPLOYEE_AUDIT_EVENTS } from "@avuny/contracts/employee"
import type { HrEmployee, HrProfileChangeRequest } from "@avuny/db"
import { auditSensitiveRead } from "../hr-security/index.js"
import {
  toMeEmployeeSummaryDto,
  toProfileChangeRequestDto,
  type ProfileChangeRequestNames,
} from "./self-service.mapper.js"
import { SELF_SERVICE_PERMISSIONS as P } from "./self-service.permissions.js"
import {
  canDecideProfileChangeRequest,
  validateProfileChangeRequest,
} from "./self-service.rules.js"
import type {
  CanDisableBlocker,
  CanDisableResult,
  SelfServiceCode,
  SelfServiceServiceDeps,
} from "./self-service.types.js"

type Code = SelfServiceCode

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
  error: SelfServiceErrorCode.HR_SELF_MODULE_DISABLED,
  msg: "Employee self-service is disabled for this organization",
})

const employeeNotLinked = (): Failure => ({
  ok: false as const,
  error: SelfServiceErrorCode.HR_SELF_EMPLOYEE_NOT_LINKED,
  msg: "No employee is linked to your account in this organization",
})

const toFailure = (outcome: Failure) =>
  fail({ error: outcome.error, msg: outcome.msg })

/**
 * Self-service service (HR 12, #471).
 *
 * Permission vs gate (D-EMP-5 pattern, repeated here): the permission
 * check runs FIRST, then the module gate, and only on writes. Reads are
 * not gated, so data stays readable while `hr_self_service` is disabled
 * (H11, D-SS-2). SPEC §7 says gate before permission; the employee
 * precedent (D-EMP-5) is permission first, and this service follows the
 * precedent so the HR services behave the same. The deviation is flagged
 * for Bot-001 in the PR body.
 *
 * Scope (D-SS-3, SPEC §4 R1) — applied HERE, in the service; routes only
 * check the permission. /me is ALWAYS own-scope: the employee id comes
 * only from the member link (`hr_employees.user_id` via
 * `findByUserId`), never from a query or body parameter. There is no
 * `read_all:hr-self` bypass and no direct-reports path. An unlinked
 * actor sees nothing: lists answer empty pages, single-row reads answer
 * 404, writes answer HR_SELF_EMPLOYEE_NOT_LINKED — never a fall-through
 * to "all" (ZERO_EMPLOYEE_ID lesson). Out-of-scope single rows read as
 * 404, never leaking existence (a change request belonging to another
 * employee is 404, not 403).
 *
 * Sections (R2, D-SS-3): a section appears only when its OWNING module
 * is effective (entitled AND enabled AND dependencies effective). A
 * section whose owner is off shows nothing, not an error — the list
 * methods answer empty pages and the home omits the section key. The
 * home itself (contracts `MeHomeDto`) carries section KEYS only, never
 * per-section summaries: summaries come from the section endpoints,
 * which the web calls separately, so the home never calls an owning
 * service and never fails on an owning permission. The
 * `hr_self_service` gate itself governs only the /me writes.
 *
 * Delegation: every section read/write goes through the owning service
 * with the actor's own id and the linked employee id (leave, attendance,
 * expenses, employee). The owning service re-checks its own permission
 * and applies its own scope; a delegated failure surfaces with the
 * owning module's code and message, unchanged. Self-service never reads
 * an owning module's tables or repositories, and posts no journals.
 *
 * Audit (H13, D-SS-1): every profile-change-request state change writes
 * an event — `hr_self.change_requested` on create,
 * `hr_self.change_decided` on decide. No sensitive values in metadata:
 * only the field name and the decision travel in metadata; the
 * proposed value never does (it may carry a corrected national id or
 * birth date). A nationalId/birthDate proposal is masked for a
 * non-requester without `read_sensitive:employee`; the requester
 * sees their own. A non-requester who sees it unmasked (detail,
 * create or decide response) first writes a required
 * `employee.sensitive_read` entry naming the employee (D-SEC-2/3,
 * G2); if that write fails the proposal is masked instead. The
 * own-only list writes no such entry. Delegated state changes (leave
 * request created, clock in/out) are logged by their owning service,
 * not twice here.
 *
 * No tax logic, no statutory figures as active data (H2/H2a/H9), no
 * quota calls. Payslips stay hidden until payroll (#469) merges
 * (D-SS-5): there is no payslip service to call and no stub data.
 * Documents stay hidden until the attachments module exists (D-SS-5).
 */
export function createSelfServiceService(deps: SelfServiceServiceDeps) {
  const repo = deps.repository

  const can = (actorId: string, action: PermissionKey, orgId: string) =>
    deps.permissions.check({ userId: actorId }, action, {
      resourceId: orgId,
      orgId,
    })

  /**
   * Service-level module gate (expenses precedent). Permission is
   * checked BEFORE the gate. Reads are not gated — only writes.
   */
  const assertSelfServiceEnabled = async (
    orgId: string
  ): Promise<Outcome<true>> => {
    const states = await deps.modules.getModuleStates(orgId)
    if (states["hr_self_service"] !== "enabled") return moduleDisabled()
    return { ok: true as const, value: true as const }
  }

  /** Section effectiveness (R2): the owning module's state, nothing else. */
  const isModuleEffective = async (
    orgId: string,
    key: ProductModuleKey
  ): Promise<boolean> => {
    const states = await deps.modules.getModuleStates(orgId)
    return states[key] === "enabled"
  }

  const audit = (
    orgId: string,
    actorId: string,
    action: ActivityLogAction,
    resourceId: string,
    metadata?: Record<string, unknown>
  ) => deps.activityLog.log({ orgId, actorId, action, resourceId, metadata })

  /** Resolve the link; null when the member has no linked employee. */
  const resolveLinkedEmployee = (
    orgId: string,
    actorId: string
  ): Promise<HrEmployee | null> =>
    deps.memberLink.resolveLinkedEmployee(orgId, actorId)

  /**
   * Display names for a change request (#835, Bot-001 inspection):
   * the UI shows names, never bare member UUIDs. Each member id
   * resolves through the same member link the service already owns
   * (`hr_employees.user_id` via `findByUserId`); a member with no
   * linked employee (an HR decider need not be one) resolves to null
   * and the UI shows an em dash. Names use the /me display
   * convention (`{firstNameEn} {lastNameEn}`, home-view precedent).
   * Ids are deduped and resolved in parallel, so a list page costs
   * one lookup per distinct member, not per row.
   */
  const resolveMemberNames = async (
    orgId: string,
    memberIds: string[]
  ): Promise<Map<string, string | null>> => {
    const names = new Map<string, string | null>()
    await Promise.all(
      [...new Set(memberIds)].map(async (memberId) => {
        const employee = await resolveLinkedEmployee(orgId, memberId)
        names.set(
          memberId,
          employee
            ? `${employee.firstNameEn} ${employee.lastNameEn}`
            : null
        )
      })
    )
    return names
  }

  /** Names for one row from a resolved map (null when unresolvable). */
  const namesFor = (
    row: HrProfileChangeRequest,
    names: Map<string, string | null>
  ): ProfileChangeRequestNames => ({
    requestedByName: names.get(row.requestedBy) ?? null,
    decidedByName: row.decidedBy
      ? (names.get(row.decidedBy) ?? null)
      : null,
  })

  /**
   * One row to its DTO, with display names resolved and the
   * D-SEC-5/G2 masking applied. Callers run any state-change audit
   * BEFORE this, so the sensitive-read entry follows it. The
   * requester sees their own proposal with no entry; a
   * non-requester needs `read_sensitive:employee` and a landed
   * required `employee.sensitive_read` entry (surface `detail`,
   * resourceId = employeeId), else the proposal is masked.
   */
  const toChangeRequestDto = async (
    actorId: string,
    orgId: string,
    row: HrProfileChangeRequest
  ): Promise<ProfileChangeRequestDto> => {
    const names = await resolveMemberNames(orgId, [
      row.requestedBy,
      ...(row.decidedBy ? [row.decidedBy] : []),
    ])
    const sensitiveField =
      row.field === "nationalId" || row.field === "birthDate"
    let includeSensitive = true
    if (sensitiveField && actorId !== row.requestedBy) {
      includeSensitive =
        (await can(actorId, P.EMPLOYEE_READ_SENSITIVE, orgId)) &&
        (await auditSensitiveRead(deps.activityLog, {
          orgId,
          actorId,
          action: EMPLOYEE_AUDIT_EVENTS.SENSITIVE_READ,
          resourceId: row.employeeId,
          grant: P.EMPLOYEE_READ_SENSITIVE,
          surface: "detail",
        }))
    }
    return toProfileChangeRequestDto(
      row,
      namesFor(row, names),
      includeSensitive
    )
  }

  /**
   * A page of rows to DTOs, with display names resolved once per
   * member. The list is the requester's own, so their proposals
   * show unmasked and no sensitive-read entry is written; a row
   * requested by someone else (not reachable through the own-only
   * list) is masked rather than disclosed unaudited.
   */
  const toChangeRequestDtos = async (
    actorId: string,
    orgId: string,
    rows: HrProfileChangeRequest[]
  ): Promise<ProfileChangeRequestDto[]> => {
    const names = await resolveMemberNames(
      orgId,
      rows.flatMap((row) => [
        row.requestedBy,
        ...(row.decidedBy ? [row.decidedBy] : []),
      ])
    )
    return rows.map((row) =>
      toProfileChangeRequestDto(
        row,
        namesFor(row, names),
        actorId === row.requestedBy
      )
    )
  }

  /**
   * Owning-service failure passthrough: a delegated call that fails
   * returns its own code and message unchanged (expenses `postEvent`
   * precedent). Callers narrow with `if (!res.success)` first, so the
   * parameter is a `Fail`: `Result`'s `Ok` arm has no `error` field.
   * The code is in `SelfServiceCode` because the union includes the
   * owning services' codes — for expenses, the service-level
   * `ExpenseServiceCode` (contracts codes plus the two accounting
   * codes the expenses service surfaces unchanged).
   */
  const propagate = <T>(res: Fail<SelfServiceCode>) =>
    fail({ error: res.error, msg: res.msg })

  const emptyLeaveSection = (
    employeeId: string,
    page: number,
    pageSize: number
  ): MeLeaveSectionDto => ({
    employeeId,
    requests: { items: [], page, pageSize, total: 0 },
    balances: { items: [], page, pageSize, total: 0 },
  })

  /* ------------------------------------------------------------------ home */

  async function getMeHome(
    actorId: string,
    orgId: string
  ): Promise<Result<MeHomeDto, Code>> {
    if (!(await can(actorId, P.READ, orgId))) return toFailure(forbidden())
    // Reads are not gated (D-SS-2): the home stays readable while
    // hr_self_service is off; sections gate on their owning modules.
    const employee = await resolveLinkedEmployee(orgId, actorId)
    if (!employee) {
      // D-SS-4 (AC3): explicit empty state, not an error.
      return ok({
        data: { linked: false, employee: null, sections: [] },
        msg: "Self-service home retrieved",
      })
    }
    // Contracts `MeHomeDto.sections` is a list of section KEYS only.
    // Presence is the owning module being effective (R2, D-SS-3); the
    // owning services are not called here — their data comes from the
    // section endpoints.
    const sections: MeHomeDto["sections"] = []
    if (await isModuleEffective(orgId, "hr_leave")) sections.push("leave")
    if (await isModuleEffective(orgId, "hr_attendance"))
      sections.push("attendance")
    if (await isModuleEffective(orgId, "hr_expenses"))
      sections.push("expenses")
    if (await isModuleEffective(orgId, "hr_self_service"))
      sections.push("profile")

    return ok({
      data: {
        linked: true,
        employee: toMeEmployeeSummaryDto(employee),
        sections,
      },
      msg: "Self-service home retrieved",
    })
  }

  /* ----------------------------------------------------------------- leave */

  async function listMyLeave(
    actorId: string,
    orgId: string,
    query: Omit<LeaveRequestOffsetListQuery, "employeeId">
  ): Promise<Result<MeLeaveSectionDto, Code>> {
    if (!(await can(actorId, P.READ, orgId))) return toFailure(forbidden())
    const employee = await resolveLinkedEmployee(orgId, actorId)
    if (!employee) {
      // OPEN ITEM O-SS-7: contracts `MeLeaveSectionDto` requires an
      // `employeeId`, but an unlinked member has none. The empty page
      // is returned without one (cast), preserving the R2 / D-SS-4
      // empty state; contracts must relax the field (or the empty-state
      // contract must change) before this cast can go away.
      return ok({
        data: {
          requests: { items: [], page: query.page, pageSize: query.pageSize, total: 0 },
          balances: { items: [], page: query.page, pageSize: query.pageSize, total: 0 },
        } as unknown as MeLeaveSectionDto,
        msg: "Leave section retrieved",
      })
    }
    if (!(await isModuleEffective(orgId, "hr_leave"))) {
      // R2: section shows nothing, not an error.
      return ok({ data: emptyLeaveSection(employee.id, query.page, query.pageSize), msg: "Leave section retrieved" })
    }
    const employeeId = employee.id
    const requests = await deps.leave.listLeaveRequests(actorId, orgId, {
      ...query,
      employeeId,
    })
    if (!requests.success) return propagate(requests)
    const balances = await deps.leave.listLeaveBalances(actorId, orgId, {
      employeeId,
      leaveTypeId: query.leaveTypeId,
      page: query.page,
      pageSize: query.pageSize,
    } satisfies LeaveBalanceOffsetListQuery)
    if (!balances.success) return propagate(balances)
    return ok({
      data: {
        employeeId,
        requests: requests.data,
        balances: balances.data,
      },
      msg: "Leave section retrieved",
    })
  }

  async function createMyLeaveRequest(
    actorId: string,
    orgId: string,
    input: Omit<CreateLeaveRequestInput, "employeeId">
  ): Promise<Result<LeaveRequestDto, Code>> {
    // D-EMP-5: permission first, then the hr_self_service gate; the
    // owning service then checks its own create permission and the
    // hr_leave gate (D-SS-3).
    if (!(await can(actorId, P.REQUEST_CHANGE, orgId)))
      return toFailure(forbidden())
    const gate = await assertSelfServiceEnabled(orgId)
    if (!gate.ok) return toFailure(gate)
    const employee = await resolveLinkedEmployee(orgId, actorId)
    if (!employee) return toFailure(employeeNotLinked())
    const created = await deps.leave.createLeaveRequest(actorId, orgId, {
      ...input,
      employeeId: employee.id,
    })
    if (!created.success) return propagate(created)
    return ok({ data: created.data, msg: "Leave request created" })
  }

  /* ------------------------------------------------------------ attendance */

  async function listMyAttendance(
    actorId: string,
    orgId: string,
    query: Omit<AttendanceRecordOffsetListQuery, "employeeId">
  ): Promise<Result<MeAttendanceSectionDto, Code>> {
    if (!(await can(actorId, P.READ, orgId))) return toFailure(forbidden())
    const employee = await resolveLinkedEmployee(orgId, actorId)
    const emptyRecords = {
      items: [],
      page: query.page,
      pageSize: query.pageSize,
      total: 0,
    }
    if (!employee) {
      // OPEN ITEM O-SS-7 (see listMyLeave): no employee id exists for
      // an unlinked member; the empty section is returned without one.
      return ok({
        data: {
          records: emptyRecords,
          openRecord: null,
        } as unknown as MeAttendanceSectionDto,
        msg: "Attendance records retrieved",
      })
    }
    if (!(await isModuleEffective(orgId, "hr_attendance"))) {
      // R2: section shows nothing, not an error.
      return ok({
        data: {
          employeeId: employee.id,
          records: emptyRecords,
          openRecord: null,
        },
        msg: "Attendance records retrieved",
      })
    }
    const records = await deps.attendance.listRecords(actorId, orgId, {
      ...query,
      employeeId: employee.id,
    })
    if (!records.success) return propagate(records)
    return ok({
      data: {
        employeeId: employee.id,
        records: records.data,
        openRecord:
          records.data.items.find((r) => r.status === "OPEN") ?? null,
      },
      msg: "Attendance records retrieved",
    })
  }

  async function clockInForMe(
    actorId: string,
    orgId: string,
    input: Omit<ClockInInput, "employeeId">
  ): Promise<Result<AttendanceRecordDto, Code>> {
    if (!(await can(actorId, P.REQUEST_CHANGE, orgId)))
      return toFailure(forbidden())
    const gate = await assertSelfServiceEnabled(orgId)
    if (!gate.ok) return toFailure(gate)
    const employee = await resolveLinkedEmployee(orgId, actorId)
    if (!employee) return toFailure(employeeNotLinked())
    const record = await deps.attendance.clockIn(actorId, orgId, {
      ...input,
      employeeId: employee.id,
    })
    if (!record.success) return propagate(record)
    return ok({ data: record.data, msg: "Clocked in" })
  }

  async function clockOutForMe(
    actorId: string,
    orgId: string,
    input: ClockOutInput
  ): Promise<Result<AttendanceRecordDto, Code>> {
    if (!(await can(actorId, P.REQUEST_CHANGE, orgId)))
      return toFailure(forbidden())
    const gate = await assertSelfServiceEnabled(orgId)
    if (!gate.ok) return toFailure(gate)
    const employee = await resolveLinkedEmployee(orgId, actorId)
    if (!employee) return toFailure(employeeNotLinked())
    // clockOut takes the record id: resolve the actor's open record
    // first. The list is already narrowed to the linked employee id,
    // so no other employee's record can be picked up here.
    const open = await deps.attendance.listRecords(actorId, orgId, {
      employeeId: employee.id,
      status: "OPEN",
      page: 1,
      pageSize: 1,
    })
    if (!open.success) return propagate(open)
    const record = open.data.items[0]
    if (!record) {
      return toFailure(
        stop(
          AttendanceErrorCode.HR_ATTENDANCE_RECORD_NOT_FOUND,
          "No open attendance record to clock out of"
        )
      )
    }
    const closed = await deps.attendance.clockOut(
      actorId,
      orgId,
      record.id,
      input
    )
    if (!closed.success) return propagate(closed)
    return ok({ data: closed.data, msg: "Clocked out" })
  }

  /* -------------------------------------------------------------- expenses */

  async function listMyExpenses(
    actorId: string,
    orgId: string,
    query: Omit<ExpenseClaimOffsetListQuery, "employeeId"> & {
      asOfDate?: ExpenseEmployeeBalanceQuery["asOfDate"]
    }
  ): Promise<Result<MeExpensesSectionDto, Code>> {
    if (!(await can(actorId, P.READ, orgId))) return toFailure(forbidden())
    const employee = await resolveLinkedEmployee(orgId, actorId)
    const emptyClaims = {
      items: [],
      page: query.page,
      pageSize: query.pageSize,
      total: 0,
    }
    if (!employee) {
      // OPEN ITEM O-SS-7 (see listMyLeave): no employee id and no
      // balance exist for an unlinked member; the empty section is
      // returned without them.
      return ok({
        data: {
          claims: emptyClaims,
          balance: null,
        } as unknown as MeExpensesSectionDto,
        msg: "Expenses section retrieved",
      })
    }
    if (!(await isModuleEffective(orgId, "hr_expenses"))) {
      // R2: section shows nothing, not an error. The balance cannot be
      // constructed while hr_expenses is off — the owning service is
      // the only source of a balance, and it refuses while off — so it
      // stays null here (see O-SS-7).
      return ok({
        data: {
          employeeId: employee.id,
          claims: emptyClaims,
          balance: null,
        } as unknown as MeExpensesSectionDto,
        msg: "Expenses section retrieved",
      })
    }
    const employeeId = employee.id
    const { asOfDate, ...claimQuery } = query
    const claims = await deps.expenses.listExpenseClaims(actorId, orgId, {
      ...claimQuery,
      employeeId,
    })
    if (!claims.success) return propagate(claims)
    const balance = await deps.expenses.getExpenseEmployeeBalance(
      actorId,
      orgId,
      { employeeId, asOfDate } satisfies ExpenseEmployeeBalanceQuery
    )
    if (!balance.success) return propagate(balance)
    return ok({
      data: {
        employeeId,
        claims: claims.data,
        balance: balance.data,
      },
      msg: "Expenses section retrieved",
    })
  }

  /* --------------------------------------------------------------- profile */

  async function getMyProfile(
    actorId: string,
    orgId: string
  ): Promise<Result<MeProfileDto, Code>> {
    if (!(await can(actorId, P.READ, orgId))) return toFailure(forbidden())
    const employee = await resolveLinkedEmployee(orgId, actorId)
    if (!employee) return toFailure(employeeNotLinked())
    // The owning service enforces its own read permission and masks
    // nationalId/birthDate without read_sensitive:employee (D-EMP-3).
    // Own payslips/salary use the own-record permission, never
    // read_sensitive (R3) — and payroll is unmerged, so no payslip
    // data is returned here at all (D-SS-5).
    const profile = await deps.employee.get(actorId, orgId, employee.id)
    if (!profile.success) return propagate(profile)
    return ok({
      data: { employee: profile.data },
      msg: "Profile retrieved",
    })
  }

  /* ------------------------------------------- profile change requests */

  async function createProfileChangeRequest(
    actorId: string,
    orgId: string,
    input: CreateProfileChangeRequestInput
  ): Promise<Result<ProfileChangeRequestDto, Code>> {
    if (!(await can(actorId, P.REQUEST_CHANGE, orgId)))
      return toFailure(forbidden())
    const gate = await assertSelfServiceEnabled(orgId)
    if (!gate.ok) return toFailure(gate)
    const employee = await resolveLinkedEmployee(orgId, actorId)
    if (!employee) return toFailure(employeeNotLinked())
    const validated = validateProfileChangeRequest(input)
    if (!validated.ok) return toFailure(stop(validated.error, validated.msg))
    const row = await repo.insertProfileChangeRequest(orgId, {
      employeeId: employee.id,
      field: validated.value.field,
      proposedValue: validated.value.proposedValue,
      requestedBy: actorId,
      status: "PENDING",
    })
    // H13: one event per state change. Metadata carries the field name
    // only — never the proposed value (H7).
    await audit(
      orgId,
      actorId,
      SELF_SERVICE_AUDIT_EVENTS.REQUEST_CHANGE,
      row.id,
      { field: row.field }
    )
    return ok({
      data: await toChangeRequestDto(actorId, orgId, row),
      msg: "Profile change request created",
    })
  }

  async function listMyProfileChangeRequests(
    actorId: string,
    orgId: string,
    query: ProfileChangeRequestOffsetListQuery
  ): Promise<Result<ProfileChangeRequestOffsetListResponse, Code>> {
    if (!(await can(actorId, P.READ, orgId))) return toFailure(forbidden())
    const employee = await resolveLinkedEmployee(orgId, actorId)
    if (!employee) {
      return ok({
        data: { items: [], page: query.page, pageSize: query.pageSize, total: 0 },
        msg: "Profile change requests retrieved",
      })
    }
    const { rows, total } = await repo.listProfileChangeRequests(orgId, {
      employeeId: employee.id,
      status: query.status,
      page: query.page,
      pageSize: query.pageSize,
    })
    const items = await toChangeRequestDtos(actorId, orgId, rows)
    return ok({
      data: {
        items,
        page: query.page,
        pageSize: query.pageSize,
        total,
      },
      msg: "Profile change requests retrieved",
    })
  }

  async function getMyProfileChangeRequest(
    actorId: string,
    orgId: string,
    id: string
  ): Promise<Result<ProfileChangeRequestDto, Code>> {
    if (!(await can(actorId, P.READ, orgId))) return toFailure(forbidden())
    // RECONCILED (item 5): a holder of `decide:hr-self` may read any
    // request in the org — the AC4 owner-approve UI journey opens the
    // detail page as the HR approver, who need not be the requester and
    // need not have a linked employee. The list stays own-only, and a
    // non-decide holder still reads only their own requests (below).
    if (await can(actorId, P.DECIDE, orgId)) {
      const row = await repo.findProfileChangeRequestById(orgId, id)
      if (!row) {
        return toFailure(
          stop(
            SelfServiceErrorCode.HR_SELF_PROFILE_CHANGE_REQUEST_NOT_FOUND,
            "Profile change request not found"
          )
        )
      }
      return ok({
        data: await toChangeRequestDto(actorId, orgId, row),
        msg: "Profile change request retrieved",
      })
    }
    const employee = await resolveLinkedEmployee(orgId, actorId)
    if (!employee) {
      return toFailure(
        stop(
          SelfServiceErrorCode.HR_SELF_PROFILE_CHANGE_REQUEST_NOT_FOUND,
          "Profile change request not found"
        )
      )
    }
    const row = await repo.findProfileChangeRequestById(orgId, id)
    // Out-of-scope single rows read as 404, never leaking existence:
    // a request belonging to another employee is indistinguishable
    // from a missing one (R4, D-EMP-8 precedent).
    if (!row || row.employeeId !== employee.id) {
      return toFailure(
        stop(
          SelfServiceErrorCode.HR_SELF_PROFILE_CHANGE_REQUEST_NOT_FOUND,
          "Profile change request not found"
        )
      )
    }
    return ok({
      data: await toChangeRequestDto(actorId, orgId, row),
      msg: "Profile change request retrieved",
    })
  }

  async function decideProfileChangeRequest(
    actorId: string,
    orgId: string,
    id: string,
    input: DecideProfileChangeRequestInput
  ): Promise<Result<DecideProfileChangeRequestResponse, Code>> {
    // D-EMP-5: permission first, then the hr_self_service gate. DECIDE
    // is NOT own-scope: the decider is an HR approver (D-SS-1), so no
    // member link is resolved here — the requester check below is the
    // H12 guard, and it needs the row, not the link.
    if (!(await can(actorId, P.DECIDE, orgId))) return toFailure(forbidden())
    const gate = await assertSelfServiceEnabled(orgId)
    if (!gate.ok) return toFailure(gate)
    const row = await repo.findProfileChangeRequestById(orgId, id)
    if (!row) {
      return toFailure(
        stop(
          SelfServiceErrorCode.HR_SELF_PROFILE_CHANGE_REQUEST_NOT_FOUND,
          "Profile change request not found"
        )
      )
    }
    const check = canDecideProfileChangeRequest(row, actorId, input.decision)
    if (!check.ok) return toFailure(stop(check.error, check.msg))
    const decided = await repo.updateProfileChangeRequest(orgId, id, {
      status: check.value.decision,
      decidedBy: actorId,
      // Contracts `DecideProfileChangeRequestInput` carries the note as
      // `note` (not `decisionNote`); the column stays `decision_note`.
      decisionNote: input.note ?? null,
      decidedAt: new Date(),
    })
    if (!decided) {
      return toFailure(
        stop(
          SelfServiceErrorCode.HR_SELF_PROFILE_CHANGE_REQUEST_NOT_FOUND,
          "Profile change request not found"
        )
      )
    }
    await audit(
      orgId,
      actorId,
      SELF_SERVICE_AUDIT_EVENTS.DECIDE,
      decided.id,
      { field: decided.field, decision: decided.status }
    )
    return ok({
      data: { request: await toChangeRequestDto(actorId, orgId, decided) },
      msg: "Profile change request decided",
    })
  }

  /* -------------------------------------------------------------- canDisable */

  /**
   * Gate wiring (FEATURES-SPEC §6 by analogy, SPEC §2): whether
   * `hr_self_service` may be disabled for this organization. Blockers
   * as data:
   * - DRAFT change requests: count + link to fix.
   * - PENDING (undecided) change requests: count + link to fix.
   * - Dependent product modules still on: none in v1 — nothing
   *   `dependsOn` `hr_self_service` (all HR modules depend on
   *   `hr_core` only), so the loop below is empty until a dependent
   *   lands.
   * - Orphaned records: none expected — employee links are soft
   *   references (plain uuids, no FK), so disabling cannot orphan a
   *   row; no blocker.
   * Disabling never deletes data and never rewrites records (H11);
   * re-enabling restores the exact prior state. No permission check
   * here: this is called by the feature-switch machinery, which owns
   * the toggle permission (expenses precedent).
   */
  async function canDisable(orgId: string): Promise<CanDisableResult> {
    const blockers: CanDisableBlocker[] = []

    const draftRequests = await repo.countDraftChangeRequests(orgId)
    if (draftRequests > 0) {
      blockers.push({
        code: "HR_SELF_HAS_DRAFT_CHANGE_REQUESTS",
        what: `${draftRequests} draft profile change request(s)`,
        howMany: draftRequests,
        link: "/hr/me/profile-change-requests?status=DRAFT",
      })
    }

    const pendingRequests = await repo.countPendingChangeRequests(orgId)
    if (pendingRequests > 0) {
      blockers.push({
        code: "HR_SELF_HAS_PENDING_CHANGE_REQUESTS",
        what: `${pendingRequests} pending profile change request(s)`,
        howMany: pendingRequests,
        link: "/hr/me/profile-change-requests?status=PENDING",
      })
    }

    const states = await deps.modules.getModuleStates(orgId)
    for (const key of HR_DEPENDENT_MODULES) {
      if (states[key] === "enabled") {
        blockers.push({
          code: "HR_SELF_DEPENDENT_MODULE_ENABLED",
          what: `${key} is enabled`,
          howMany: 1,
          link: "/settings/modules",
        })
      }
    }

    return { allowed: blockers.length === 0, blockers }
  }

  return {
    getMeHome,
    listMyLeave,
    createMyLeaveRequest,
    listMyAttendance,
    clockInForMe,
    clockOutForMe,
    listMyExpenses,
    getMyProfile,
    createProfileChangeRequest,
    listMyProfileChangeRequests,
    getMyProfileChangeRequest,
    decideProfileChangeRequest,
    canDisable,
  }
}

/**
 * Product modules that depend on `hr_self_service`: none yet — nothing
 * hard-depends on self-service in v1. The loop in `canDisable` stays so
 * a future dependent is one entry.
 */
const HR_DEPENDENT_MODULES: readonly ProductModuleKey[] = []
