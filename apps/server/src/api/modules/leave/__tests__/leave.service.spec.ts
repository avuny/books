import { describe, expect, it } from "vitest"
import { RoleErrorCode } from "@avuny/contracts"
import { LeaveErrorCode } from "@avuny/contracts/leave"
import type {
  HrEmployee,
  HrHoliday,
  HrHolidayCalendar,
  HrLeaveLedger,
  HrLeavePolicy,
  HrLeaveRequest,
  HrLeaveType,
  HrShift,
  HrShiftAssignment,
} from "@avuny/db"
import { createLeaveService } from "../leave.service.js"
import {
  createFakeLeaveRepository,
  makeAttendanceRecordRow,
  makeEmployeeRow,
  makeHolidayCalendarRow,
  makeHolidayRow,
  makeLeaveLedgerEntryRow,
  makeLeavePolicyRow,
  makeLeaveRequestRow,
  makeLeaveTypeRow,
  makeShiftAssignmentRow,
  makeShiftRow,
  FakeActivityLog,
  FakeModuleGate,
  FakePermissionChecker,
  FakeScopeResolver,
} from "../testing.js"

const ACTOR = "actor-1"
const MANAGER_USER = "manager-user-1"
const ORG = "org-1"

const annualType = makeLeaveTypeRow()
const annualPolicy = makeLeavePolicyRow()
const dayShift = makeShiftRow()
const dayAssignment = makeShiftAssignmentRow()
const mainCalendar = makeHolidayCalendarRow()
const wednesdayHoliday = makeHolidayRow()

type Initial = {
  employees?: HrEmployee[]
  types?: HrLeaveType[]
  policies?: HrLeavePolicy[]
  requests?: HrLeaveRequest[]
  ledger?: HrLeaveLedger[]
  shifts?: HrShift[]
  assignments?: HrShiftAssignment[]
  calendars?: HrHolidayCalendar[]
  holidays?: HrHoliday[]
}

function setup(initial: Initial = {}) {
  const repository = createFakeLeaveRepository({
    employees: initial.employees ?? [
      // employee-1 reports to employee-2 (the manager), whose linked
      // user is the manager caller.
      makeEmployeeRow(),
      makeEmployeeRow({
        id: "employee-2",
        code: "HR-EMP-000002",
        firstNameEn: "Grace",
        userId: MANAGER_USER,
      }),
    ],
    types: initial.types ?? [annualType],
    policies: initial.policies ?? [annualPolicy],
    requests: initial.requests ?? [],
    ledger: initial.ledger ?? [],
    shifts: initial.shifts ?? [dayShift],
    assignments: initial.assignments ?? [dayAssignment],
    calendars: initial.calendars ?? [mainCalendar],
    holidays: initial.holidays ?? [wednesdayHoliday],
  })
  // employee-1's manager is employee-2 (when the fixture has one).
  if (repository.employees.has("employee-2")) {
    repository.employees.get("employee-1")!.managerId = "employee-2"
  }
  const permissions = new FakePermissionChecker()
  const activityLog = new FakeActivityLog()
  const modules = new FakeModuleGate()
  const scope = new FakeScopeResolver()
  const service = createLeaveService({
    repository,
    permissions,
    activityLog,
    modules,
    scope,
  })
  return { service, repository, permissions, activityLog, modules, scope }
}

const createTypeInput = {
  code: "SICK",
  nameEn: "Sick leave",
  nameAr: "إجازة مرضية",
  paid: true,
  requiresAttachment: false,
  maxConsecutiveDays: 10,
  carryOverMode: "NONE" as const,
}

const createRequestInput = {
  employeeId: "employee-1",
  leaveTypeId: "leave-type-1",
  startDate: "2026-01-05",
  endDate: "2026-01-06",
  startHalfDay: false,
  endHalfDay: false,
  reason: "Family trip",
}

/**
 * Give employee-1 a balance through the adjust endpoint.
 * `days` is whole days; the ledger stores integer half-day units
 * (1 day = 2 units), so 10 days funds 20 half units.
 */
async function fundBalance(t: ReturnType<typeof setup>, days = 10) {
  const result = await t.service.adjustLeaveLedger(ACTOR, ORG, {
    employeeId: "employee-1",
    leaveTypeId: "leave-type-1",
    entryType: "ADJUSTMENT",
    quantityHalfUnits: days * 2,
    reason: "Test funding",
    effectiveDate: "2026-01-01",
  })
  expect(result.success).toBe(true)
  return result
}

/** Create a draft request through the service (fails the test if not ok). */
async function draftRequest(
  t: ReturnType<typeof setup>,
  input: typeof createRequestInput = createRequestInput
) {
  const result = await t.service.createLeaveRequest(ACTOR, ORG, input)
  expect(result.success).toBe(true)
  if (!result.success) throw new Error("create failed in helper")
  return result.data
}

describe("leave service", () => {
  /* ---------------------------------------------------------- authorization */

  it("D-EMP-5: a denied permission beats the module gate on writes", async () => {
    const t = setup()
    t.permissions.deny("create:hr-leave-type")
    t.modules.setState("hr_leave", "disabled")
    const result = await t.service.createLeaveType(ACTOR, ORG, createTypeInput)
    expect(result.success).toBe(false)
    if (result.success) throw new Error("expected failure")
    expect(result.error).toBe(RoleErrorCode.ROLE_PERMISSION_DENIED)
  })

  it("refuses writes while hr_leave is disabled, but leaves reads open", async () => {
    const t = setup()
    t.modules.setState("hr_leave", "disabled")
    const write = await t.service.createLeaveType(ACTOR, ORG, createTypeInput)
    expect(write.success).toBe(false)
    if (write.success) throw new Error("expected failure")
    expect(write.error).toBe(LeaveErrorCode.HR_LEAVE_TYPE_MODULE_DISABLED)

    const read = await t.service.listLeaveTypes(ACTOR, ORG, {
      page: 1,
      pageSize: 20,
    })
    expect(read.success).toBe(true)
  })

  /* ---------------------------------------------------------- leave types */

  it("creates, reads, updates and deletes a leave type", async () => {
    const t = setup()
    const created = await t.service.createLeaveType(ACTOR, ORG, createTypeInput)
    expect(created.success).toBe(true)
    if (!created.success) throw new Error("create failed")
    expect(created.data.code).toBe("SICK")
    // New types start DRAFT (D-HR-8): the accountant / Khaled
    // activates them; the service never creates an ACTIVE type.
    expect(created.data.status).toBe("DRAFT")

    const read = await t.service.getLeaveType(ACTOR, ORG, created.data.id)
    expect(read.success).toBe(true)

    const updated = await t.service.updateLeaveType(ACTOR, ORG, created.data.id, {
      maxConsecutiveDays: 5,
    })
    expect(updated.success).toBe(true)
    if (!updated.success) throw new Error("update failed")
    expect(updated.data.maxConsecutiveDays).toBe(5)

    const deleted = await t.service.deleteLeaveType(ACTOR, ORG, created.data.id)
    expect(deleted.success).toBe(true)
    const gone = await t.service.getLeaveType(ACTOR, ORG, created.data.id)
    expect(gone.success).toBe(false)
  })

  it("refuses a duplicate type code (409)", async () => {
    const t = setup()
    const clash = await t.service.createLeaveType(ACTOR, ORG, {
      ...createTypeInput,
      code: "ANNUAL",
    })
    expect(clash.success).toBe(false)
    if (clash.success) throw new Error("expected failure")
    expect(clash.error).toBe(LeaveErrorCode.HR_LEAVE_TYPE_CODE_CONFLICT)
  })

  /* ---------------------------------------------------------- day counting (R2) */

  it("R2/AC5: skips weekly-off days and holidays when counting", async () => {
    const t = setup()
    // Mon 2026-01-05 .. Fri 2026-01-09: Wed is a holiday, Fri is
    // weekly-off → 3 days = 6 integer half-day units.
    const result = await t.service.createLeaveRequest(ACTOR, ORG, {
      ...createRequestInput,
      startDate: "2026-01-05",
      endDate: "2026-01-09",
    })
    expect(result.success).toBe(true)
    if (!result.success) throw new Error("create failed")
    expect(result.data.daysHalfUnits).toBe(6)
  })

  it("R2: refuses a range with no working days (422 INVALID_DATE_RANGE)", async () => {
    const t = setup()
    const result = await t.service.createLeaveRequest(ACTOR, ORG, {
      ...createRequestInput,
      startDate: "2026-01-09",
      endDate: "2026-01-10",
    })
    expect(result.success).toBe(false)
    if (result.success) throw new Error("expected failure")
    expect(result.error).toBe(
      LeaveErrorCode.HR_LEAVE_REQUEST_INVALID_DATE_RANGE
    )
  })

  it("day-count preview is a read-only computation (no gate, no rows)", async () => {
    const t = setup()
    t.modules.setState("hr_leave", "disabled")
    const preview = await t.service.previewLeaveDayCount(ACTOR, ORG, {
      employeeId: "employee-1",
      leaveTypeId: "leave-type-1",
      startDate: "2026-01-05",
      endDate: "2026-01-06",
      startHalfDay: false,
      endHalfDay: false,
    })
    expect(preview.success).toBe(true)
    if (!preview.success) throw new Error("preview failed")
    expect(preview.data.daysHalfUnits).toBe(4)
    expect(preview.data.workingDates).toEqual(["2026-01-05", "2026-01-06"])

    const halfDay = await t.service.previewLeaveDayCount(ACTOR, ORG, {
      employeeId: "employee-1",
      leaveTypeId: "leave-type-1",
      startDate: "2026-01-05",
      endDate: "2026-01-05",
      startHalfDay: true,
      endHalfDay: false,
    })
    expect(halfDay.success).toBe(true)
    if (!halfDay.success) throw new Error("preview failed")
    expect(halfDay.data.daysHalfUnits).toBe(1)
  })

  /* ---------------------------------------------------------- balance (R1) */

  it("R1: the balance is the ledger sum and approval writes the USAGE row", async () => {
    const t = setup()
    await fundBalance(t, 10)
    const draft = await draftRequest(t)
    const submitted = await t.service.submitLeaveRequest(ACTOR, ORG, draft.id)
    expect(submitted.success).toBe(true)

    const decided = await t.service.decideLeaveRequest(MANAGER_USER, ORG, draft.id, {
      decision: "APPROVED",
    })
    expect(decided.success).toBe(true)
    if (!decided.success) throw new Error("decide failed")
    expect(decided.data.excusedDates).toEqual(["2026-01-05", "2026-01-06"])

    const balances = await t.service.listLeaveBalances(ACTOR, ORG, {
      employeeId: "employee-1",
      page: 1,
      pageSize: 20,
    })
    expect(balances.success).toBe(true)
    if (!balances.success) throw new Error("balances failed")
    // Funded 20 half units, used 4 (2 days) → balance 16.
    expect(balances.data.items[0]?.balanceHalfUnits).toBe(16)
    expect(balances.data.items[0]?.accruedHalfUnits).toBe(20)
    expect(balances.data.items[0]?.usedHalfUnits).toBe(4)

    const usage = [...t.repository.ledger.values()].find(
      (r) => r.kind === "USAGE"
    )
    // USAGE stores days as numeric(10, 2): -4 half units = -2.00 days.
    expect(usage?.days).toBe("-2.00")
    expect(usage?.requestId).toBe(draft.id)

    const events = t.activityLog.entries.map((e) => e.action)
    expect(events).toContain("hr_leave_request.approved")
    // The `adjusted` event comes from the funding adjust call above,
    // not from the approval: approval writes the USAGE row silently.
    expect(events).toContain("hr_leave_ledger.adjusted")
  })

  it("AC2: refuses submit with insufficient balance (409)", async () => {
    const t = setup()
    // 1 day funded (2 half units) against a 2-day request (4 units).
    await fundBalance(t, 1)
    const draft = await draftRequest(t)
    const submitted = await t.service.submitLeaveRequest(ACTOR, ORG, draft.id)
    expect(submitted.success).toBe(false)
    if (submitted.success) throw new Error("expected failure")
    expect(submitted.error).toBe(
      LeaveErrorCode.HR_LEAVE_REQUEST_INSUFFICIENT_BALANCE
    )
  })

  it("#1425: a create-only member can submit and cancel their draft; neither create nor update is refused", async () => {
    const t = setup()
    await fundBalance(t, 10)
    const draft = await draftRequest(t)
    t.permissions.deny("update:hr-leave-request")
    const submitted = await t.service.submitLeaveRequest(ACTOR, ORG, draft.id)
    expect(submitted.success).toBe(true)
    if (!submitted.success) throw new Error("submit failed")
    expect(submitted.data.status).toBe("PENDING")
    const second = await draftRequest(t)
    const cancelled = await t.service.cancelLeaveRequest(ACTOR, ORG, second.id)
    expect(cancelled.success).toBe(true)
    const third = await draftRequest(t)
    t.permissions.deny("create:hr-leave-request")
    const refused = await t.service.submitLeaveRequest(ACTOR, ORG, third.id)
    expect(refused.success).toBe(false)
    if (refused.success) throw new Error("expected failure")
    expect(refused.error).toBe(RoleErrorCode.ROLE_PERMISSION_DENIED)
  })

  it("#1425: create alone cannot cancel an APPROVED request; update still can, with the refund", async () => {
    const t = setup()
    await fundBalance(t, 10)
    const draft = await draftRequest(t)
    await t.service.submitLeaveRequest(ACTOR, ORG, draft.id)
    await t.service.decideLeaveRequest(MANAGER_USER, ORG, draft.id, {
      decision: "APPROVED",
    })
    const ledgerBefore = t.repository.ledger.size
    t.permissions.deny("update:hr-leave-request")
    const refused = await t.service.cancelLeaveRequest(ACTOR, ORG, draft.id)
    expect(refused.success).toBe(false)
    if (refused.success) throw new Error("expected failure")
    expect(refused.error).toBe(RoleErrorCode.ROLE_PERMISSION_DENIED)
    // Balance untouched: no compensating ADJUSTMENT was written.
    expect(t.repository.ledger.size).toBe(ledgerBefore)
    t.permissions.allow("update:hr-leave-request")
    const cancelled = await t.service.cancelLeaveRequest(ACTOR, ORG, draft.id)
    expect(cancelled.success).toBe(true)
    if (!cancelled.success) throw new Error("cancel failed")
    expect(cancelled.data.status).toBe("CANCELLED")
    const balances = await t.service.listLeaveBalances(ACTOR, ORG, {
      employeeId: "employee-1",
      page: 1,
      pageSize: 20,
    })
    expect(balances.success).toBe(true)
    if (!balances.success) throw new Error("balances failed")
    // 20 funded - 4 used + 4 refunded = 20 half units.
    expect(balances.data.items[0]?.balanceHalfUnits).toBe(20)
  })

  /* ---------------------------------------------------------- approval (R4) */

  it("R4/H12: refuses self-approval, accepts the manager, refuses a non-manager", async () => {
    const t = setup()
    await fundBalance(t, 10)
    const draft = await draftRequest(t)
    await t.service.submitLeaveRequest(ACTOR, ORG, draft.id)

    // The requester (actor-1) cannot decide their own request.
    const self = await t.service.decideLeaveRequest(ACTOR, ORG, draft.id, {
      decision: "APPROVED",
    })
    expect(self.success).toBe(false)
    if (self.success) throw new Error("expected failure")
    expect(self.error).toBe(LeaveErrorCode.HR_LEAVE_REQUEST_SELF_APPROVAL)

    // A user who is not the manager cannot decide it either.
    const stranger = await t.service.decideLeaveRequest("stranger-1", ORG, draft.id, {
      decision: "APPROVED",
    })
    expect(stranger.success).toBe(false)
    if (stranger.success) throw new Error("expected failure")
    expect(stranger.error).toBe(LeaveErrorCode.HR_LEAVE_REQUEST_FORBIDDEN)

    // The manager decides it.
    const decided = await t.service.decideLeaveRequest(MANAGER_USER, ORG, draft.id, {
      decision: "APPROVED",
    })
    expect(decided.success).toBe(true)
  })

  it("R4: with no manager, any approve-holder decides (HR fallback, D-HR-7)", async () => {
    const t = setup({
      employees: [makeEmployeeRow()],
    })
    await fundBalance(t, 10)
    const draft = await draftRequest(t)
    await t.service.submitLeaveRequest(ACTOR, ORG, draft.id)
    const decided = await t.service.decideLeaveRequest("hr-officer-1", ORG, draft.id, {
      decision: "APPROVED",
    })
    expect(decided.success).toBe(true)
  })

  it("D-LVE-8: a REJECTED decision logs hr_leave_request.updated", async () => {
    const t = setup()
    await fundBalance(t, 10)
    const draft = await draftRequest(t)
    await t.service.submitLeaveRequest(ACTOR, ORG, draft.id)
    const rejected = await t.service.decideLeaveRequest(MANAGER_USER, ORG, draft.id, {
      decision: "REJECTED",
      note: "Coverage needed that week",
    })
    expect(rejected.success).toBe(true)
    if (!rejected.success) throw new Error("decide failed")
    expect(rejected.data.request.status).toBe("REJECTED")
    expect(rejected.data.excusedDates).toEqual([])

    // The registry has no `reject` action and no
    // `hr_leave_request.rejected` event, so the rejection is logged
    // under the update action's event. The submit above logs an
    // `hr_leave_request.updated` entry first, so match the entry
    // that carries the decision, not the first update entry.
    const updated = t.activityLog.entries.find(
      (e) =>
        e.action === "hr_leave_request.updated" &&
        e.metadata?.decision === "REJECTED"
    )
    expect(updated?.metadata).toMatchObject({ decision: "REJECTED" })
    expect(
      t.activityLog.entries.some(
        (e) => (e.action as string) === "hr_leave_request.rejected"
      )
    ).toBe(false)

    // A decided request cannot be decided again.
    const again = await t.service.decideLeaveRequest(MANAGER_USER, ORG, draft.id, {
      decision: "APPROVED",
    })
    expect(again.success).toBe(false)
    if (again.success) throw new Error("expected failure")
    expect(again.error).toBe(LeaveErrorCode.HR_LEAVE_REQUEST_ALREADY_DECIDED)
  })

  it("deciding a DRAFT request is an invalid state (409)", async () => {
    const t = setup()
    const draft = await draftRequest(t)
    const decided = await t.service.decideLeaveRequest(MANAGER_USER, ORG, draft.id, {
      decision: "APPROVED",
    })
    expect(decided.success).toBe(false)
    if (decided.success) throw new Error("expected failure")
    expect(decided.error).toBe(LeaveErrorCode.HR_LEAVE_REQUEST_INVALID_STATE)
  })

  /* ---------------------------------------------------------- overlap (R3) */

  it("R3: refuses a submit overlapping an approved request", async () => {
    const t = setup({
      requests: [
        makeLeaveRequestRow({
          id: "leave-request-approved",
          startDate: "2026-01-05",
          endDate: "2026-01-06",
          status: "APPROVED",
          requestedBy: "someone-else",
        }),
      ],
    })
    await fundBalance(t, 10)
    const draft = await draftRequest(t)
    const submitted = await t.service.submitLeaveRequest(ACTOR, ORG, draft.id)
    expect(submitted.success).toBe(false)
    if (submitted.success) throw new Error("expected failure")
    expect(submitted.error).toBe(LeaveErrorCode.HR_LEAVE_REQUEST_OVERLAP)
  })

  /* ---------------------------------------------------------- cancel + accrual */

  it("cancelling an approved request refunds the balance (R1)", async () => {
    const t = setup()
    await fundBalance(t, 10)
    const draft = await draftRequest(t)
    await t.service.submitLeaveRequest(ACTOR, ORG, draft.id)
    await t.service.decideLeaveRequest(MANAGER_USER, ORG, draft.id, {
      decision: "APPROVED",
    })
    const cancelled = await t.service.cancelLeaveRequest(ACTOR, ORG, draft.id)
    expect(cancelled.success).toBe(true)
    if (!cancelled.success) throw new Error("cancel failed")
    expect(cancelled.data.status).toBe("CANCELLED")

    const balances = await t.service.listLeaveBalances(ACTOR, ORG, {
      employeeId: "employee-1",
      page: 1,
      pageSize: 20,
    })
    expect(balances.success).toBe(true)
    if (!balances.success) throw new Error("balances failed")
    // 20 funded − 4 used + 4 refunded = 20 half units.
    expect(balances.data.items[0]?.balanceHalfUnits).toBe(20)
  })

  it("R6/AC4: the accrual run is a scaffold in v1 — it creates no rows", async () => {
    const t = setup({
      ledger: [],
    })
    const first = await t.service.runLeaveAccrual(ACTOR, ORG, {
      period: "2026-01",
      limit: 100,
    })
    expect(first.success).toBe(true)
    if (!first.success) throw new Error("accrual failed")
    // Both active employees are processed; neither accrues, because
    // no monthly accrual rate exists in the contracts/DB surface
    // (policies carry only a total entitlement; types carry only a
    // free-text accrualRuleRef). `created` stays 0 until a rate
    // source exists — see the open question in the PR body.
    expect(first.data.processed).toBe(2)
    expect(first.data.created).toBe(0)
    expect(first.data.skipped).toBe(2)
    // #1571: the run says why it credited nothing instead of returning a
    // bare skip count. Both employees match the policy and neither has a
    // row yet, so both are the v1 no-rate scaffold.
    expect(first.data.reasons).toEqual([
      { reason: "NO_ACCRUAL_RATE_CONFIGURED", count: 2 },
    ])

    const second = await t.service.runLeaveAccrual(ACTOR, ORG, {
      period: "2026-01",
      limit: 100,
    })
    expect(second.success).toBe(true)
    if (!second.success) throw new Error("accrual failed")
    expect(second.data.created).toBe(0)
    expect(second.data.skipped).toBe(2)
    expect(
      [...t.repository.ledger.values()].filter((r) => r.kind === "ACCRUAL")
    ).toHaveLength(0)
  })

  it("R6/D-LVE-6: a re-run never duplicates an existing accrual row", async () => {
    const t = setup({
      ledger: [makeLeaveLedgerEntryRow()],
    })
    const run = await t.service.runLeaveAccrual(ACTOR, ORG, {
      period: "2026-01",
      limit: 100,
    })
    expect(run.success).toBe(true)
    if (!run.success) throw new Error("accrual failed")
    expect(run.data.created).toBe(0)
    expect(
      [...t.repository.ledger.values()].filter((r) => r.kind === "ACCRUAL")
    ).toHaveLength(1)
    // #1571: "already accrued" and "no rate exists" are different facts
    // and a re-run must not report them as the same silent skip.
    expect(run.data.reasons).toEqual([
      { reason: "ALREADY_ACCRUED", count: 1 },
      { reason: "NO_ACCRUAL_RATE_CONFIGURED", count: 1 },
    ])
  })

  it("#1571: an employee with no applicable policy is reported, not counted as a clean run", async () => {
    const t = setup({ policies: [] })
    const run = await t.service.runLeaveAccrual(ACTOR, ORG, {
      period: "2026-01",
      limit: 100,
    })
    expect(run.success).toBe(true)
    if (!run.success) throw new Error("accrual failed")
    expect(run.data.processed).toBe(2)
    expect(run.data.created).toBe(0)
    expect(run.data.skipped).toBe(2)
    expect(run.data.reasons).toEqual([
      { reason: "NO_MATCHING_POLICY", count: 2 },
    ])
  })

  it("#1571: a grade-scoped policy is reported as unsupported scope, not as a clean run", async () => {
    const t = setup({
      policies: [makeLeavePolicyRow({ gradeId: "grade-1" })],
    })
    const run = await t.service.runLeaveAccrual(ACTOR, ORG, {
      period: "2026-01",
      limit: 100,
    })
    expect(run.success).toBe(true)
    if (!run.success) throw new Error("accrual failed")
    expect(run.data.created).toBe(0)
    expect(run.data.reasons).toEqual([
      { reason: "POLICY_SCOPE_UNSUPPORTED", count: 2 },
    ])
  })

  it("#1571: an employee id that no longer resolves is reported, and skipped never exceeds processed", async () => {
    const t = setup()
    const run = await t.service.runLeaveAccrual(ACTOR, ORG, {
      period: "2026-01",
      employeeIds: ["employee-1", "ghost-employee"],
      limit: 100,
    })
    expect(run.success).toBe(true)
    if (!run.success) throw new Error("accrual failed")
    expect(run.data.processed).toBe(2)
    expect(run.data.created).toBe(0)
    expect(run.data.skipped).toBe(2)
    expect(run.data.skipped).toBeLessThanOrEqual(run.data.processed)
    expect(run.data.reasons).toEqual([
      { reason: "EMPLOYEE_NOT_FOUND", count: 1 },
      { reason: "NO_ACCRUAL_RATE_CONFIGURED", count: 1 },
    ])
  })

  it("R6: refuses a malformed accrual period (422)", async () => {
    const t = setup()
    const run = await t.service.runLeaveAccrual(ACTOR, ORG, {
      period: "2026-13",
      limit: 100,
    })
    expect(run.success).toBe(false)
    if (run.success) throw new Error("expected failure")
    expect(run.error).toBe(LeaveErrorCode.HR_LEAVE_ACCRUAL_INVALID_PERIOD)
  })

  /* ---------------------------------------------------------- scope + canDisable */

  it("scope: an 'own' actor sees only their own requests", async () => {
    const t = setup({
      requests: [
        makeLeaveRequestRow({ id: "req-own", employeeId: "employee-1" }),
        makeLeaveRequestRow({
          id: "req-other",
          employeeId: "employee-2",
        }),
      ],
    })
    t.scope.setScope("own", "employee-1")
    t.permissions.deny("read_all:hr-leave-request")
    const listed = await t.service.listLeaveRequests(ACTOR, ORG, {
      page: 1,
      pageSize: 20,
    })
    expect(listed.success).toBe(true)
    if (!listed.success) throw new Error("list failed")
    expect(listed.data.items.map((r) => r.id)).toEqual(["req-own"])
  })

  it("canDisable blocks on drafts, pending approvals and hr_payroll", async () => {
    const t = setup({
      requests: [
        makeLeaveRequestRow({ status: "DRAFT" }),
        makeLeaveRequestRow({ id: "req-pending", status: "PENDING" }),
      ],
    })
    t.modules.setState("hr_payroll", "enabled")
    const blocked = await t.service.canDisable(ORG)
    expect(blocked.allowed).toBe(false)
    expect(blocked.blockers.map((b) => b.code)).toEqual([
      "HR_LEAVE_HAS_DRAFT_REQUESTS",
      "HR_LEAVE_HAS_PENDING_REQUESTS",
      "HR_LEAVE_DEPENDENT_MODULE_ENABLED",
    ])

    const clean = setup()
    const allowed = await clean.service.canDisable(ORG)
    expect(allowed).toEqual({ allowed: true, blockers: [] })
  })

  it("R5: approval names the attendance records it excuses without writing them", async () => {
    const t = setup()
    t.repository.records.set(
      "record-1",
      makeAttendanceRecordRow({ workDate: "2026-01-05", status: "CLOSED" })
    )
    await fundBalance(t, 10)
    const draft = await draftRequest(t)
    await t.service.submitLeaveRequest(ACTOR, ORG, draft.id)
    await t.service.decideLeaveRequest(MANAGER_USER, ORG, draft.id, {
      decision: "APPROVED",
    })
    // The attendance record is untouched: still CLOSED, never rewritten.
    expect(t.repository.records.get("record-1")?.status).toBe("CLOSED")
    const approved = t.activityLog.entries.find(
      (e) => e.action === "hr_leave_request.approved"
    )
    expect(approved?.metadata).toMatchObject({
      attendanceRecordIds: ["record-1"],
      excusedDates: ["2026-01-05", "2026-01-06"],
    })
  })
})

describe("#1401 option B: request_change:hr-self on own row", () => {
  it("Employee-only actor creates own leave request; another row refused; scope_all does not widen", async () => {
    const t = setup()
    t.permissions.deny("create:hr-leave-request")
    t.permissions.deny("read_all:hr-leave-request")
    t.scope.setScope("own", "employee-1")
    const own = await t.service.createLeaveRequest(ACTOR, ORG, createRequestInput)
    expect(own.success).toBe(true)
    const other = await t.service.createLeaveRequest(ACTOR, ORG, {
      ...createRequestInput,
      employeeId: "employee-2",
    })
    expect(other.success).toBe(false)
    // Edge that makes B safe: request_change + scope_all, still refused.
    t.scope.setScope("all", "employee-1")
    const widened = await t.service.createLeaveRequest(ACTOR, ORG, {
      ...createRequestInput,
      employeeId: "employee-2",
    })
    expect(widened.success).toBe(false)
    // Manager shape (same statements): own row succeeds.
    t.scope.setScope("own", "employee-2")
    const managerOwn = await t.service.createLeaveRequest(MANAGER_USER, ORG, {
      ...createRequestInput,
      employeeId: "employee-2",
    })
    expect(managerOwn.success).toBe(true)
  })

  it("without request_change:hr-self the create check still refuses own row", async () => {
    const t = setup()
    t.permissions.deny("create:hr-leave-request")
    t.permissions.deny("request_change:hr-self")
    t.scope.setScope("own", "employee-1")
    const result = await t.service.createLeaveRequest(ACTOR, ORG, createRequestInput)
    expect(result.success).toBe(false)
  })
})

describe("#1837: request_change:hr-self submits/cancels own leave request", () => {
  it("Employee-only actor submits and cancels own request; another row and scope_all widening refused", async () => {
    const t = setup()
    await fundBalance(t, 10)
    const own = await draftRequest(t)
    const other = await draftRequest(t, {
      ...createRequestInput,
      employeeId: "employee-2",
    })
    // Shipped Employee shape: request_change only, no create/update.
    t.permissions.deny("create:hr-leave-request")
    t.permissions.deny("update:hr-leave-request")
    t.permissions.deny("read_all:hr-leave-request")
    t.scope.setScope("own", "employee-1")
    const submitted = await t.service.submitLeaveRequest(ACTOR, ORG, own.id)
    expect(submitted.success).toBe(true)
    if (!submitted.success) throw new Error("submit failed")
    expect(submitted.data.status).toBe("PENDING")
    const cancelled = await t.service.cancelLeaveRequest(ACTOR, ORG, own.id)
    expect(cancelled.success).toBe(true)
    // Another employee's row: refused even with scope_all, because
    // the equality, not the scope, is the boundary.
    t.scope.setScope("all", "employee-1")
    const otherSubmit = await t.service.submitLeaveRequest(ACTOR, ORG, other.id)
    expect(otherSubmit.success).toBe(false)
    const otherCancel = await t.service.cancelLeaveRequest(ACTOR, ORG, other.id)
    expect(otherCancel.success).toBe(false)
    expect(t.repository.requests.get(other.id)?.status).toBe("DRAFT")
  })

  it("without request_change:hr-self submit and cancel of own row are refused", async () => {
    const t = setup()
    await fundBalance(t, 10)
    const own = await draftRequest(t)
    t.permissions.deny("create:hr-leave-request")
    t.permissions.deny("update:hr-leave-request")
    t.permissions.deny("request_change:hr-self")
    t.scope.setScope("own", "employee-1")
    const submitted = await t.service.submitLeaveRequest(ACTOR, ORG, own.id)
    expect(submitted.success).toBe(false)
    const cancelled = await t.service.cancelLeaveRequest(ACTOR, ORG, own.id)
    expect(cancelled.success).toBe(false)
    expect(t.repository.requests.get(own.id)?.status).toBe("DRAFT")
  })

  it("cancelling an APPROVED own request stays update-only for Employee-only actor", async () => {
    const t = setup()
    await fundBalance(t, 10)
    const own = await draftRequest(t)
    await t.service.submitLeaveRequest(ACTOR, ORG, own.id)
    await t.service.decideLeaveRequest(MANAGER_USER, ORG, own.id, {
      decision: "APPROVED",
    })
    const ledgerBefore = t.repository.ledger.size
    t.permissions.deny("create:hr-leave-request")
    t.permissions.deny("update:hr-leave-request")
    t.scope.setScope("own", "employee-1")
    const refused = await t.service.cancelLeaveRequest(ACTOR, ORG, own.id)
    expect(refused.success).toBe(false)
    if (refused.success) throw new Error("expected failure")
    expect(refused.error).toBe(RoleErrorCode.ROLE_PERMISSION_DENIED)
    expect(t.repository.ledger.size).toBe(ledgerBefore)
    expect(t.repository.requests.get(own.id)?.status).toBe("APPROVED")
  })
})
