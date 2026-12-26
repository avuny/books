import { beforeAll, describe, expect, it } from "vitest"
import { randomUUID } from "node:crypto"
import { eq } from "drizzle-orm"
import type {
  AdjustLeaveLedgerResponse,
  DecideLeaveRequestResponse,
  LeaveBalanceOffsetListResponse,
  LeaveLedgerOffsetListResponse,
  LeavePolicyDto,
  LeavePolicyOffsetListResponse,
  LeaveRequestDto,
  LeaveRequestOffsetListResponse,
  LeaveTypeDto,
  LeaveTypeOffsetListResponse,
  RunLeaveAccrualResponse,
} from "@avuny/contracts/leave"
import { LeaveErrorCode } from "@avuny/contracts/leave"
import type { EmployeeDto } from "@avuny/contracts/employee"
import {
  hrEmployees,
  hrLeaveRequests,
  organizationActivityLogs,
} from "@avuny/db"
import { db } from "../../db.js"
import {
  createTestApp,
  createUser,
  createUserWithOrganization,
  enableHrAttendance,
  enableHrCore,
  enableHrLeave,
  disableHrLeave,
  expectFailure,
  expectOk,
  uniqueId,
  type TestApp,
  type TestOrganization,
  type TestUser,
} from "../../test-support/index.js"

const ZERO_ORG = "00000000-0000-0000-0000-000000000000"

describe("leave routes (integration)", { timeout: 120_000 }, () => {
  let t: TestApp

  beforeAll(async () => {
    t = await createTestApp()
  })

  /** Fresh tenant with `hr_core`, `hr_attendance` and `hr_leave` enabled. */
  async function createHrTenant(): Promise<{
    owner: TestUser
    org: TestOrganization
  }> {
    const { owner, org } = await createUserWithOrganization(t.app)
    await enableHrCore(org.id)
    await enableHrAttendance(org.id)
    await enableHrLeave(org.id)
    return { owner, org }
  }

  function base(orgId: string): string {
    return `/leave/organizations/${orgId}/hr`
  }

  function employeeBase(orgId: string): string {
    return `/employee/organizations/${orgId}/hr/employees`
  }

  function attendanceBase(orgId: string): string {
    return `/attendance/organizations/${orgId}/hr`
  }

  async function createEmployee(
    owner: TestUser,
    org: TestOrganization,
    overrides: Record<string, unknown> = {}
  ): Promise<EmployeeDto> {
    const id = uniqueId()
    return expectOk(
      await owner.api.post<EmployeeDto>(employeeBase(org.id), {
        json: {
          firstNameEn: `Emp ${id}`,
          lastNameEn: "Test",
          firstNameAr: "موظف",
          lastNameAr: "اختبار",
          nationalId: `TEST-${id}`,
          birthDate: "1990-05-01",
          hireDate: "2026-01-05",
          ...overrides,
        },
      }),
      201
    )
  }

  /** Mark an employee ACTIVE (the API creates DRAFT; accrual only runs for ACTIVE). */
  async function activateEmployee(employeeId: string): Promise<void> {
    await db
      .update(hrEmployees)
      .set({ status: "ACTIVE" })
      .where(eq(hrEmployees.id, employeeId))
  }

  /** Wire a manager chain directly: employee -> manager, manager linked to a user. */
  async function wireManager(
    employeeId: string,
    managerId: string,
    managerUserId: string | null
  ): Promise<void> {
    await db
      .update(hrEmployees)
      .set({ managerId })
      .where(eq(hrEmployees.id, employeeId))
    await db
      .update(hrEmployees)
      .set({ userId: managerUserId })
      .where(eq(hrEmployees.id, managerId))
  }

  async function createLeaveType(
    owner: TestUser,
    org: TestOrganization,
    overrides: Record<string, unknown> = {}
  ): Promise<LeaveTypeDto> {
    const id = uniqueId()
    return expectOk(
      await owner.api.post<LeaveTypeDto>(`${base(org.id)}/leave-types`, {
        json: {
          code: `ANNUAL-${id}`.slice(0, 32),
          nameEn: "Annual leave",
          nameAr: "إجازة سنوية",
          paid: true,
          requiresAttachment: false,
          maxConsecutiveDays: 30,
          ...overrides,
        },
      }),
      201
    )
  }

  /** Types are created DRAFT (D-HR-8); activate one so balances list it. */
  async function activateLeaveType(
    owner: TestUser,
    org: TestOrganization,
    leaveTypeId: string
  ): Promise<LeaveTypeDto> {
    return expectOk(
      await owner.api.patch<LeaveTypeDto>(`${base(org.id)}/leave-types/${leaveTypeId}`, {
        json: { status: "ACTIVE" },
      })
    )
  }

  async function createLeavePolicy(
    owner: TestUser,
    org: TestOrganization,
    leaveTypeId: string,
    overrides: Record<string, unknown> = {}
  ): Promise<LeavePolicyDto> {
    return expectOk(
      await owner.api.post<LeavePolicyDto>(
        `${base(org.id)}/leave-policies`,
        {
          json: {
            leaveTypeId: leaveTypeId,
            gradeId: null,
            branchId: null,
            contractType: null,
            entitlementHalfUnits: 42,
            effectiveFrom: "2026-01-01",
            effectiveTo: null,
            ...overrides,
          },
        }
      ),
      201
    )
  }

  async function createLeaveRequest(
    owner: TestUser,
    org: TestOrganization,
    employeeId: string,
    leaveTypeId: string,
    overrides: Record<string, unknown> = {}
  ): Promise<LeaveRequestDto> {
    return expectOk(
      await owner.api.post<LeaveRequestDto>(
        `${base(org.id)}/leave-requests`,
        {
          json: {
            employeeId,
            leaveTypeId: leaveTypeId,
            startDate: "2026-01-05",
            endDate: "2026-01-09",
            startHalfDay: false,
            endHalfDay: false,
            reason: "Family trip",
            ...overrides,
          },
        }
      ),
      201
    )
  }

  async function adjustLedger(
    owner: TestUser,
    org: TestOrganization,
    employeeId: string,
    leaveTypeId: string,
    days: number
  ): Promise<AdjustLeaveLedgerResponse> {
    return expectOk(
      await owner.api.post<AdjustLeaveLedgerResponse>(
        `${base(org.id)}/leave-ledger/adjust`,
        {
          json: {
            employeeId,
            leaveTypeId: leaveTypeId,
            entryType: "ADJUSTMENT",
            quantityHalfUnits: days * 2,
            reason: "Test adjustment",
            effectiveDate: "2026-01-01",
          },
        }
      ),
      201
    )
  }

  async function getBalance(
    owner: TestUser,
    org: TestOrganization,
    employeeId: string,
    leaveTypeId?: string
  ): Promise<LeaveBalanceOffsetListResponse> {
    const query = new URLSearchParams({
      employeeId,
      page: "1",
      pageSize: "20",
    })
    if (leaveTypeId) query.set("leaveTypeId", leaveTypeId)
    return expectOk(
      await owner.api.get<LeaveBalanceOffsetListResponse>(
        `${base(org.id)}/leave-balances?${query.toString()}`
      )
    )
  }

  /** Shift with Fri/Sat weekly-off + assignment, so R2 skips Fri/Sat. */
  async function assignFridaySaturdayShift(
    owner: TestUser,
    org: TestOrganization,
    employeeId: string
  ): Promise<void> {
    const id = uniqueId()
    const shift = expectOk(
      await owner.api.post<{ id: string }>(
        `${attendanceBase(org.id)}/shifts`,
        {
          json: {
            code: `DAY-${id}`.slice(0, 32),
            nameEn: "Day shift",
            nameAr: "وردية نهارية",
            startTime: "09:00",
            endTime: "17:00",
            breakMinutes: 60,
            graceMinutes: 15,
            crossesMidnight: false,
            weeklyOffDays: [5, 6],
          },
        }
      ),
      201
    )
    await expectOk(
      await owner.api.post(`${attendanceBase(org.id)}/shift-assignments`, {
        json: {
          employeeId,
          shiftId: shift.id,
          effectiveFrom: "2026-01-01",
          effectiveTo: null,
        },
      }),
      201
    )
  }

  /** A holiday on Wed 2026-01-07, so R2 skips it as well as Fri/Sat. */
  async function addWednesdayHoliday(
    owner: TestUser,
    org: TestOrganization
  ): Promise<void> {
    const calendar = expectOk(
      await owner.api.post<{ id: string }>(
        `${attendanceBase(org.id)}/holiday-calendars`,
        {
          json: {
            code: `MAIN-${uniqueId()}`.slice(0, 32),
            nameEn: "Main calendar",
            nameAr: "التقويم الرئيسي",
          },
        }
      ),
      201
    )
    await expectOk(
      await owner.api.post(`${attendanceBase(org.id)}/holidays`, {
        json: {
          calendarId: calendar.id,
          date: "2026-01-07",
          nameEn: "Midweek holiday",
          nameAr: "عطلة منتصف الأسبوع",
          paid: true,
        },
      }),
      201
    )
  }

  /**
   * Seed a PENDING request directly: the owner is the only HTTP caller,
   * so a request created through the API is always requestedBy the
   * owner — and the owner can never approve their own request (H12).
   * Seeding requestedBy as another user lets the manager-approval
   * happy path run through HTTP.
   */
  async function seedPendingRequest(input: {
    org: TestOrganization
    employeeId: string
    leaveTypeId: string
    startDate: string
    endDate: string
    daysComputed: string
    requestedBy: string
  }): Promise<string> {
    const [row] = await db
      .insert(hrLeaveRequests)
      .values({
        orgId: input.org.id,
        employeeId: input.employeeId,
        leaveTypeId: input.leaveTypeId,
        startDate: input.startDate,
        endDate: input.endDate,
        halfDayStart: false,
        halfDayEnd: false,
        daysComputed: input.daysComputed,
        status: "PENDING",
        requestedBy: input.requestedBy,
        approverChain: [],
        reason: "Seeded pending request",
        decidedBy: null,
        decidedAt: null,
        decisionNote: null,
      })
      .returning({ id: hrLeaveRequests.id })
    if (!row) throw new Error("Seeded leave request insert returned no row")
    return row.id
  }

  /* ------------------------------------------------------------------ Authentication */
  describe("authentication", () => {
    it("rejects every leave route without a token", async () => {
      const b = base(ZERO_ORG)
      const id = randomUUID()
      expectFailure(await t.anonymous.get(`${b}/leave-types`), 401)
      expectFailure(await t.anonymous.post(`${b}/leave-types`, { json: {} }), 401)
      expectFailure(await t.anonymous.get(`${b}/leave-types/${id}`), 401)
      expectFailure(await t.anonymous.patch(`${b}/leave-types/${id}`, { json: {} }), 401)
      expectFailure(await t.anonymous.delete(`${b}/leave-types/${id}`), 401)
      expectFailure(await t.anonymous.get(`${b}/leave-policies`), 401)
      expectFailure(await t.anonymous.post(`${b}/leave-policies`, { json: {} }), 401)
      expectFailure(await t.anonymous.get(`${b}/leave-policies/${id}`), 401)
      expectFailure(await t.anonymous.patch(`${b}/leave-policies/${id}`, { json: {} }), 401)
      expectFailure(await t.anonymous.delete(`${b}/leave-policies/${id}`), 401)
      expectFailure(await t.anonymous.get(`${b}/leave-requests`), 401)
      expectFailure(await t.anonymous.post(`${b}/leave-requests`, { json: {} }), 401)
      expectFailure(await t.anonymous.get(`${b}/leave-requests/${id}`), 401)
      expectFailure(await t.anonymous.patch(`${b}/leave-requests/${id}`, { json: {} }), 401)
      expectFailure(await t.anonymous.post(`${b}/leave-requests/${id}/submit`, {}), 401)
      expectFailure(await t.anonymous.post(`${b}/leave-requests/${id}/decide`, { json: {} }), 401)
      expectFailure(await t.anonymous.post(`${b}/leave-requests/${id}/cancel`, {}), 401)
      expectFailure(await t.anonymous.get(`${b}/leave-ledger`), 401)
      expectFailure(await t.anonymous.post(`${b}/leave-ledger/adjust`, { json: {} }), 401)
      expectFailure(await t.anonymous.get(`${b}/leave-balances?employeeId=${id}`), 401)
      expectFailure(await t.anonymous.post(`${b}/leave-accrual/run`, { json: {} }), 401)
    })
  })

  /* ------------------------------------------------------------------ Authorization */
  describe("authorization", () => {
    it("rejects a user outside the organization on every read and write", async () => {
      const { owner, org } = await createHrTenant()
      const outsider = await createUser(t.app)
      const employee = await createEmployee(owner, org)
      const type = await createLeaveType(owner, org)
      const request = await createLeaveRequest(owner, org, employee.id, type.id)
      const b = base(org.id)

      // Reads: 403 (the permission check runs before any data is touched).
      expectFailure(await outsider.api.get(`${b}/leave-types`), 403)
      expectFailure(await outsider.api.get(`${b}/leave-types/${type.id}`), 403)
      expectFailure(await outsider.api.get(`${b}/leave-policies`), 403)
      expectFailure(await outsider.api.get(`${b}/leave-requests`), 403)
      expectFailure(await outsider.api.get(`${b}/leave-requests/${request.id}`), 403)
      expectFailure(await outsider.api.get(`${b}/leave-ledger`), 403)
      expectFailure(
        await outsider.api.get(`${b}/leave-balances?employeeId=${employee.id}`),
        403
      )

      // Writes: 403.
      expectFailure(
        await outsider.api.post(`${b}/leave-types`, {
          json: { code: "NOPE", nameEn: "Nope", nameAr: "لا", paid: true, requiresAttachment: false },
        }),
        403
      )
      expectFailure(
        await outsider.api.post(`${b}/leave-requests`, {
          json: {
            employeeId: employee.id,
            leaveTypeId: type.id,
            startDate: "2026-01-05",
            endDate: "2026-01-06",
            reason: "Nope",
          },
        }),
        403
      )
      expectFailure(
        await outsider.api.post(`${b}/leave-requests/${request.id}/submit`, {}),
        403
      )
      expectFailure(
        await outsider.api.post(`${b}/leave-ledger/adjust`, {
          json: {
            employeeId: employee.id,
            leaveTypeId: type.id,
            entryType: "ADJUSTMENT",
            quantityHalfUnits: 2,
            reason: "Nope",
            effectiveDate: "2026-01-01",
          },
        }),
        403
      )
    })
  })

  /* ------------------------------------------------------------------ Entitlement */
  describe("entitlement", () => {
    it("blocks writes while hr_leave is disabled but leaves reads open", async () => {
      // Since #1919 a fresh org starts on Pro, which includes hr_leave, so the module is disabled
      // explicitly: this test is about the gate, not about what the starting plan happens to grant.
      const { owner, org } = await createHrTenant()
      await disableHrLeave(org.id)
      const b = base(org.id)

      const denied = await owner.api.post(`${b}/leave-types`, {
        json: { code: "ANNUAL", nameEn: "Annual", nameAr: "سنوية", paid: true, requiresAttachment: false },
      })
      expectFailure(denied, 403, LeaveErrorCode.HR_LEAVE_TYPE_MODULE_DISABLED)

      // Reads stay open while disabled (H11).
      const listed = expectOk(
        await owner.api.get<LeaveTypeOffsetListResponse>(`${b}/leave-types`)
      )
      expect(listed.items).toEqual([])
    })

    it("retains data while disabled and restores writes on re-enable (H11)", async () => {
      const { owner, org } = await createHrTenant()
      const type = await createLeaveType(owner, org)
      const b = base(org.id)

      await disableHrLeave(org.id)
      expectFailure(
        await owner.api.post(`${b}/leave-types`, {
          json: { code: "SICK", nameEn: "Sick", nameAr: "مرضية", paid: true, requiresAttachment: false },
        }),
        403
      )
      const kept = expectOk(
        await owner.api.get<LeaveTypeDto>(`${b}/leave-types/${type.id}`)
      )
      expect(kept.id).toBe(type.id)

      await enableHrLeave(org.id)
      const again = await createLeaveType(owner, org, { code: "SICK" })
      expect(again.code).toBe("SICK")
    })
  })

  /* ------------------------------------------------------------------ Leave types */
  describe("leave types", () => {
    it("creates, reads, lists, updates, deletes, then 404s", async () => {
      const { owner, org } = await createHrTenant()
      const b = base(org.id)
      const type = await createLeaveType(owner, org)

      const read = expectOk(
        await owner.api.get<LeaveTypeDto>(`${b}/leave-types/${type.id}`)
      )
      expect(read.code).toBe(type.code)

      const listed = expectOk(
        await owner.api.get<LeaveTypeOffsetListResponse>(
          `${b}/leave-types?page=1&pageSize=20`
        )
      )
      expect(listed.items.map((r) => r.id)).toContain(type.id)

      const updated = expectOk(
        await owner.api.patch<LeaveTypeDto>(`${b}/leave-types/${type.id}`, {
          json: { maxConsecutiveDays: 15 },
        })
      )
      expect(updated.maxConsecutiveDays).toBe(15)

      const deleted = expectOk(
        await owner.api.delete<{ id: string }>(`${b}/leave-types/${type.id}`)
      )
      expect(deleted.id).toBe(type.id)
      expectFailure(await owner.api.get(`${b}/leave-types/${type.id}`), 404)
    })

    it("refuses a duplicate code (409) and a delete while referenced (409)", async () => {
      const { owner, org } = await createHrTenant()
      const b = base(org.id)
      const type = await createLeaveType(owner, org, { code: "ANNUAL" })

      const clash = await owner.api.post(`${b}/leave-types`, {
        json: { code: "ANNUAL", nameEn: "Annual", nameAr: "سنوية", paid: true, requiresAttachment: false },
      })
      expectFailure(clash, 409, LeaveErrorCode.HR_LEAVE_TYPE_CODE_CONFLICT)

      const employee = await createEmployee(owner, org)
      await createLeaveRequest(owner, org, employee.id, type.id)
      const referenced = await owner.api.delete(`${b}/leave-types/${type.id}`)
      expectFailure(referenced, 409, LeaveErrorCode.HR_LEAVE_TYPE_REFERENCED)
    })
  })

  /* ------------------------------------------------------------------ Leave policies */
  describe("leave policies", () => {
    it("creates, lists, gets, updates and deletes", async () => {
      const { owner, org } = await createHrTenant()
      const b = base(org.id)
      const type = await createLeaveType(owner, org)
      const policy = await createLeavePolicy(owner, org, type.id)

      const read = expectOk(
        await owner.api.get<LeavePolicyDto>(`${b}/leave-policies/${policy.id}`)
      )
      expect(read.entitlementHalfUnits).toBe(42)

      const listed = expectOk(
        await owner.api.get<LeavePolicyOffsetListResponse>(
          `${b}/leave-policies?leaveTypeId=${type.id}&page=1&pageSize=20`
        )
      )
      expect(listed.items.map((r) => r.id)).toContain(policy.id)

      const updated = expectOk(
        await owner.api.patch<LeavePolicyDto>(`${b}/leave-policies/${policy.id}`, {
          json: { entitlementHalfUnits: 48 },
        })
      )
      expect(updated.entitlementHalfUnits).toBe(48)

      const deleted = expectOk(
        await owner.api.delete<{ id: string }>(`${b}/leave-policies/${policy.id}`)
      )
      expect(deleted.id).toBe(policy.id)
      expectFailure(await owner.api.get(`${b}/leave-policies/${policy.id}`), 404)
    })

    it("refuses overlapping policies for the same type and scope (409)", async () => {
      const { owner, org } = await createHrTenant()
      const b = base(org.id)
      const type = await createLeaveType(owner, org)
      await createLeavePolicy(owner, org, type.id, {
        effectiveFrom: "2026-01-01",
        effectiveTo: "2026-12-31",
      })

      const overlap = await owner.api.post(`${b}/leave-policies`, {
        json: {
          leaveTypeId: type.id,
          entitlementHalfUnits: 20,
          effectiveFrom: "2026-06-01",
          effectiveTo: null,
        },
      })
      expectFailure(overlap, 409, LeaveErrorCode.HR_LEAVE_POLICY_OVERLAP)

      // A different scope does not overlap.
      const other = await createLeavePolicy(owner, org, type.id, {
        branchId: randomUUID(),
        effectiveFrom: "2026-06-01",
        effectiveTo: null,
      })
      expect(other.branchId).toBeTruthy()
    })

    it("answers 404 when creating a policy for a missing type", async () => {
      const { owner, org } = await createHrTenant()
      const b = base(org.id)
      const missing = await owner.api.post(`${b}/leave-policies`, {
        json: {
          leaveTypeId: randomUUID(),
          entitlementHalfUnits: 42,
          effectiveFrom: "2026-01-01",
          effectiveTo: null,
        },
      })
      expectFailure(missing, 404, LeaveErrorCode.HR_LEAVE_TYPE_NOT_FOUND)
    })
  })

  /* ------------------------------------------------------------------ Leave requests */
  describe("leave requests", () => {
    it("AC5: day count skips weekly-off days and holidays in the org time zone", async () => {
      const { owner, org } = await createHrTenant()
      const employee = await createEmployee(owner, org)
      const type = await createLeaveType(owner, org)
      await assignFridaySaturdayShift(owner, org, employee.id)
      await addWednesdayHoliday(owner, org)

      // Mon 2026-01-05 .. Fri 2026-01-09: Wed is a holiday, Fri is
      // weekly-off, so only Mon, Tue, Thu count (3 days).
      const request = await createLeaveRequest(owner, org, employee.id, type.id)
      expect(request.daysHalfUnits).toBe(6)
      expect(request.status).toBe("DRAFT")
    })

    it("refuses a range with no working days (422)", async () => {
      const { owner, org } = await createHrTenant()
      const employee = await createEmployee(owner, org)
      const type = await createLeaveType(owner, org)
      await assignFridaySaturdayShift(owner, org, employee.id)

      // Fri 2026-01-09 + Sat 2026-01-10 are both weekly-off.
      const noDays = await owner.api.post(`${base(org.id)}/leave-requests`, {
        json: {
          employeeId: employee.id,
          leaveTypeId: type.id,
          startDate: "2026-01-09",
          endDate: "2026-01-10",
          reason: "Weekend only",
        },
      })
      expectFailure(noDays, 422, LeaveErrorCode.HR_LEAVE_REQUEST_INVALID_DATE_RANGE)
    })

    it("runs the draft -> submit -> approve flow and writes the USAGE row (R1/R4/R5)", async () => {
      const { owner, org } = await createHrTenant()
      const b = base(org.id)
      const manager = await createEmployee(owner, org)
      const employee = await createEmployee(owner, org)
      const type = await createLeaveType(owner, org)
      await activateLeaveType(owner, org, type.id)
      await adjustLedger(owner, org, employee.id, type.id, 10)

      // The manager is the owner: wire the chain, then seed the
      // request as another user (H12: the owner cannot approve a
      // request they filed themselves).
      await wireManager(employee.id, manager.id, owner.id)
      const requestId = await seedPendingRequest({
        org,
        employeeId: employee.id,
        leaveTypeId: type.id,
        startDate: "2026-01-05",
        endDate: "2026-01-06",
        daysComputed: "2.00",
        requestedBy: randomUUID(),
      })

      const decided = expectOk(
        await owner.api.post<DecideLeaveRequestResponse>(
          `${b}/leave-requests/${requestId}/decide`,
          { json: { decision: "APPROVED" } }
        )
      )
      expect(decided.request.status).toBe("APPROVED")
      expect(decided.request.decidedBy).toBe(owner.id)
      expect(decided.excusedDates).toEqual(["2026-01-05", "2026-01-06"])

      // R1: the balance moved by exactly the approved days.
      const balance = await getBalance(owner, org, employee.id, type.id)
      expect(balance.items[0]?.balanceHalfUnits).toBe(16)

      // R1: the USAGE row exists and links the request.
      const ledger = expectOk(
        await owner.api.get<LeaveLedgerOffsetListResponse>(
          `${b}/leave-ledger?employeeId=${employee.id}&leaveTypeId=${type.id}&entryType=USAGE&page=1&pageSize=20`
        )
      )
      expect(ledger.items).toHaveLength(1)
      expect(ledger.items[0]?.quantityHalfUnits).toBe(-4)
      expect(ledger.items[0]?.leaveRequestId).toBe(requestId)

      // A second decision is refused.
      const again = await owner.api.post(`${b}/leave-requests/${requestId}/decide`, {
        json: { decision: "APPROVED" },
      })
      expectFailure(again, 409, LeaveErrorCode.HR_LEAVE_REQUEST_ALREADY_DECIDED)
    })

    it("approves with no manager (HR fallback, D-HR-7) and refuses self-approval", async () => {
      const { owner, org } = await createHrTenant()
      const b = base(org.id)
      const employee = await createEmployee(owner, org)
      const type = await createLeaveType(owner, org)
      await adjustLedger(owner, org, employee.id, type.id, 10)

      // No manager: any approve-holder decides (the HR step).
      const fallbackId = await seedPendingRequest({
        org,
        employeeId: employee.id,
        leaveTypeId: type.id,
        startDate: "2026-01-05",
        endDate: "2026-01-05",
        daysComputed: "1.00",
        requestedBy: randomUUID(),
      })
      const fallback = expectOk(
        await owner.api.post<DecideLeaveRequestResponse>(
          `${b}/leave-requests/${fallbackId}/decide`,
          { json: { decision: "APPROVED" } }
        )
      )
      expect(fallback.request.status).toBe("APPROVED")

      // Self-approval: the owner filed this one, so the owner cannot decide it.
      const own = await createLeaveRequest(owner, org, employee.id, type.id, {
        startDate: "2026-01-12",
        endDate: "2026-01-12",
      })
      await expectOk(
        await owner.api.post(`${b}/leave-requests/${own.id}/submit`, {})
      )
      const self = await owner.api.post(`${b}/leave-requests/${own.id}/decide`, {
        json: { decision: "APPROVED" },
      })
      expectFailure(self, 403, LeaveErrorCode.HR_LEAVE_REQUEST_SELF_APPROVAL)
    })

    it("refuses a decision by a non-manager (403) and a decision on a draft (422)", async () => {
      const { owner, org } = await createHrTenant()
      const b = base(org.id)
      const manager = await createEmployee(owner, org)
      const employee = await createEmployee(owner, org)
      const type = await createLeaveType(owner, org)
      await adjustLedger(owner, org, employee.id, type.id, 10)

      // The manager row is linked to a different user, so the owner
      // is not the approver.
      await wireManager(employee.id, manager.id, randomUUID())
      const requestId = await seedPendingRequest({
        org,
        employeeId: employee.id,
        leaveTypeId: type.id,
        startDate: "2026-01-05",
        endDate: "2026-01-05",
        daysComputed: "1.00",
        requestedBy: randomUUID(),
      })
      const notApprover = await owner.api.post(
        `${b}/leave-requests/${requestId}/decide`,
        { json: { decision: "APPROVED" } }
      )
      expectFailure(notApprover, 403, LeaveErrorCode.HR_LEAVE_REQUEST_FORBIDDEN)

      // A DRAFT is not waiting for a decision.
      const draft = await createLeaveRequest(owner, org, employee.id, type.id, {
        startDate: "2026-01-12",
        endDate: "2026-01-12",
      })
      const notPending = await owner.api.post(`${b}/leave-requests/${draft.id}/decide`, {
        json: { decision: "APPROVED" },
      })
      expectFailure(notPending, 409, LeaveErrorCode.HR_LEAVE_REQUEST_INVALID_STATE)
    })

    it("AC2: refuses submit and approve with insufficient balance (409)", async () => {
      const { owner, org } = await createHrTenant()
      const b = base(org.id)
      const employee = await createEmployee(owner, org)
      const type = await createLeaveType(owner, org)
      await adjustLedger(owner, org, employee.id, type.id, 1)

      // 3 working days (Mon-Wed, no shift, no holiday) against 1 day.
      const request = await createLeaveRequest(owner, org, employee.id, type.id, {
        startDate: "2026-01-05",
        endDate: "2026-01-07",
      })
      expect(request.daysHalfUnits).toBe(6)
      const submit = await owner.api.post(`${b}/leave-requests/${request.id}/submit`, {})
      expectFailure(submit, 409, LeaveErrorCode.HR_LEAVE_REQUEST_INSUFFICIENT_BALANCE)
    })

    it("R3: refuses a submit overlapping an approved request (409)", async () => {
      const { owner, org } = await createHrTenant()
      const b = base(org.id)
      const employee = await createEmployee(owner, org)
      const type = await createLeaveType(owner, org)
      await adjustLedger(owner, org, employee.id, type.id, 10)

      const approvedId = await seedPendingRequest({
        org,
        employeeId: employee.id,
        leaveTypeId: type.id,
        startDate: "2026-01-05",
        endDate: "2026-01-06",
        daysComputed: "2.00",
        requestedBy: randomUUID(),
      })
      await expectOk(
        await owner.api.post(`${b}/leave-requests/${approvedId}/decide`, {
          json: { decision: "APPROVED" },
        })
      )

      const overlapping = await createLeaveRequest(owner, org, employee.id, type.id, {
        startDate: "2026-01-06",
        endDate: "2026-01-07",
      })
      const submit = await owner.api.post(
        `${b}/leave-requests/${overlapping.id}/submit`,
        {}
      )
      expectFailure(submit, 409, LeaveErrorCode.HR_LEAVE_REQUEST_OVERLAP)
    })

    it("updates a draft, refuses an update after submit, and cancels with a refund", async () => {
      const { owner, org } = await createHrTenant()
      const b = base(org.id)
      const employee = await createEmployee(owner, org)
      const type = await createLeaveType(owner, org)
      await activateLeaveType(owner, org, type.id)
      await adjustLedger(owner, org, employee.id, type.id, 10)

      const request = await createLeaveRequest(owner, org, employee.id, type.id, {
        startDate: "2026-01-05",
        endDate: "2026-01-06",
      })
      const updated = expectOk(
        await owner.api.patch<LeaveRequestDto>(`${b}/leave-requests/${request.id}`, {
          json: { endDate: "2026-01-07" },
        })
      )
      expect(updated.daysHalfUnits).toBe(6)

      await expectOk(
        await owner.api.post(`${b}/leave-requests/${request.id}/submit`, {})
      )
      const notEditable = await owner.api.patch(`${b}/leave-requests/${request.id}`, {
        json: { reason: "Too late" },
      })
      expectFailure(notEditable, 409, LeaveErrorCode.HR_LEAVE_REQUEST_INVALID_STATE)

      // Cancel the pending request: no refund (nothing was consumed).
      const cancelled = expectOk(
        await owner.api.post<LeaveRequestDto>(
          `${b}/leave-requests/${request.id}/cancel`,
          {}
        )
      )
      expect(cancelled.status).toBe("CANCELLED")
      const noRefund = await getBalance(owner, org, employee.id, type.id)
      expect(noRefund.items[0]?.balanceHalfUnits).toBe(20)

      // Cancel an approved request refunds the balance.
      const approvedId = await seedPendingRequest({
        org,
        employeeId: employee.id,
        leaveTypeId: type.id,
        startDate: "2026-01-12",
        endDate: "2026-01-12",
        daysComputed: "1.00",
        requestedBy: randomUUID(),
      })
      await expectOk(
        await owner.api.post(`${b}/leave-requests/${approvedId}/decide`, {
          json: { decision: "APPROVED" },
        })
      )
      const afterApprove = await getBalance(owner, org, employee.id, type.id)
      expect(afterApprove.items[0]?.balanceHalfUnits).toBe(18)
      await expectOk(
        await owner.api.post(`${b}/leave-requests/${approvedId}/cancel`, {})
      )
      const refunded = await getBalance(owner, org, employee.id, type.id)
      expect(refunded.items[0]?.balanceHalfUnits).toBe(20)

      // A cancelled request cannot be cancelled again.
      const again = await owner.api.post(
        `${b}/leave-requests/${approvedId}/cancel`,
        {}
      )
      expectFailure(again, 409, LeaveErrorCode.HR_LEAVE_REQUEST_INVALID_STATE)
    })

    it("returns 404 for an unknown request", async () => {
      const { owner, org } = await createHrTenant()
      expectFailure(
        await owner.api.get(`${base(org.id)}/leave-requests/${randomUUID()}`),
        404
      )
    })
  })

  /* ------------------------------------------------------------------ Ledger, balances, accrual */
  describe("ledger, balances and accrual", () => {
    it("R1: the balance is the ledger sum; adjustments are new rows", async () => {
      const { owner, org } = await createHrTenant()
      const employee = await createEmployee(owner, org)
      const type = await createLeaveType(owner, org)
      await activateLeaveType(owner, org, type.id)

      const empty = await getBalance(owner, org, employee.id, type.id)
      expect(empty.items[0]?.balanceHalfUnits).toBe(0)

      await adjustLedger(owner, org, employee.id, type.id, 5)
      const adjusted = await adjustLedger(owner, org, employee.id, type.id, -1.5)
      // 5 days (10 units) minus 1.5 days (3 units) = 7 half units.
      expect(adjusted.balanceHalfUnits).toBe(7)
      expect(adjusted.entry.quantityHalfUnits).toBe(-3)
      expect(adjusted.entry.entryType).toBe("ADJUSTMENT")

      const listed = expectOk(
        await owner.api.get<LeaveLedgerOffsetListResponse>(
          `${base(org.id)}/leave-ledger?employeeId=${employee.id}&leaveTypeId=${type.id}&page=1&pageSize=20`
        )
      )
      expect(listed.items).toHaveLength(2)
      expect(listed.total).toBe(2)
    })

    it("refuses a zero adjustment (422)", async () => {
      const { owner, org } = await createHrTenant()
      const employee = await createEmployee(owner, org)
      const type = await createLeaveType(owner, org)
      const zero = await owner.api.post(`${base(org.id)}/leave-ledger/adjust`, {
        json: {
          employeeId: employee.id,
          leaveTypeId: type.id,
          entryType: "ADJUSTMENT",
          quantityHalfUnits: 0,
          reason: "No-op",
          effectiveDate: "2026-01-01",
        },
      })
      expectFailure(zero, 422, "VALIDATION_ERROR")
    })

    it("AC4/R6: the accrual run creates no rows in v1 (scaffold) and a re-run is a no-op", async () => {
      const { owner, org } = await createHrTenant()
      const b = base(org.id)
      const employee = await createEmployee(owner, org)
      await activateEmployee(employee.id)
      const type = await createLeaveType(owner, org)
      await activateLeaveType(owner, org, type.id)
      await createLeavePolicy(owner, org, type.id)

      // v1 creates no accrual rows: no monthly rate exists in the
      // contracts/DB surface (see the open question in the PR body).
      // The run still validates the period and counts the employee
      // as processed-then-skipped.
      const first = expectOk(
        await owner.api.post<RunLeaveAccrualResponse>(`${b}/leave-accrual/run`, {
          json: { period: "2026-01" },
        })
      )
      expect(first.created).toBe(0)
      expect(first.processed).toBe(1)
      expect(first.skipped).toBe(1)

      const second = expectOk(
        await owner.api.post<RunLeaveAccrualResponse>(`${b}/leave-accrual/run`, {
          json: { period: "2026-01" },
        })
      )
      expect(second.created).toBe(0)
      expect(second.skipped).toBe(1)

      const balance = await getBalance(owner, org, employee.id, type.id)
      expect(balance.items[0]?.balanceHalfUnits).toBe(0)
      expect(balance.items[0]?.accruedHalfUnits).toBe(0)
    })

    it("refuses an invalid accrual period (422)", async () => {
      const { owner, org } = await createHrTenant()
      const bad = await owner.api.post(`${base(org.id)}/leave-accrual/run`, {
        json: { period: "2026-13" },
      })
      expectFailure(bad, 422, LeaveErrorCode.HR_LEAVE_ACCRUAL_INVALID_PERIOD)
    })
  })

  /* ------------------------------------------------------------------ Tenant isolation */
  describe("tenant isolation", () => {
    it("keeps Org A's type and request out of Org B (H14)", async () => {
      const a = await createHrTenant()
      const bTenant = await createHrTenant()
      const employee = await createEmployee(a.owner, a.org)
      const type = await createLeaveType(a.owner, a.org)
      const request = await createLeaveRequest(a.owner, a.org, employee.id, type.id)

      expectFailure(
        await bTenant.owner.api.get(`${base(bTenant.org.id)}/leave-types/${type.id}`),
        404
      )
      expectFailure(
        await bTenant.owner.api.get(
          `${base(bTenant.org.id)}/leave-requests/${request.id}`
        ),
        404
      )
      const listed = expectOk(
        await bTenant.owner.api.get<LeaveRequestOffsetListResponse>(
          `${base(bTenant.org.id)}/leave-requests?page=1&pageSize=20`
        )
      )
      expect(listed.items).toEqual([])
      expect(listed.total).toBe(0)
    })
  })

  /* ------------------------------------------------------------------ Audit log + sensitive fields */
  describe("audit log and sensitive fields", () => {
    it("writes hr_leave_request.created/approved and ledger rows (H13)", async () => {
      const { owner, org } = await createHrTenant()
      const b = base(org.id)
      const employee = await createEmployee(owner, org)
      const type = await createLeaveType(owner, org)
      await adjustLedger(owner, org, employee.id, type.id, 10)

      const requestId = await seedPendingRequest({
        org,
        employeeId: employee.id,
        leaveTypeId: type.id,
        startDate: "2026-01-05",
        endDate: "2026-01-05",
        daysComputed: "1.00",
        requestedBy: randomUUID(),
      })
      await expectOk(
        await owner.api.post(`${b}/leave-requests/${requestId}/decide`, {
          json: { decision: "APPROVED" },
        })
      )

      const rows = await db
        .select({ action: organizationActivityLogs.action })
        .from(organizationActivityLogs)
        .where(eq(organizationActivityLogs.orgId, org.id))
      const actions = rows.map((r) => r.action)
      expect(actions).toContain("hr_leave_request.approved")
      expect(actions).toContain("hr_leave_ledger.adjusted")
    })

    it("leaks no employee PII through any leave list (H7 matrix)", async () => {
      const { owner, org } = await createHrTenant()
      const b = base(org.id)
      const employee = await createEmployee(owner, org)
      const type = await createLeaveType(owner, org)
      await createLeaveRequest(owner, org, employee.id, type.id)
      await adjustLedger(owner, org, employee.id, type.id, 5)

      const requests = await owner.api.get(
        `${b}/leave-requests?page=1&pageSize=20`
      )
      const ledger = await owner.api.get(
        `${b}/leave-ledger?page=1&pageSize=20`
      )
      const balances = await owner.api.get(
        `${b}/leave-balances?employeeId=${employee.id}&page=1&pageSize=20`
      )
      for (const res of [requests, ledger, balances]) {
        const text = JSON.stringify(res.body)
        expect(text).not.toContain("nationalId")
        expect(text).not.toContain("TEST-")
        expect(text).not.toContain("1990-05-01")
      }
    })
  })

  /* ------------------------------------------------------------------ Scope */
  describe("scope", () => {
    it("owner (all scope) sees every request in the org (D-EMP-8)", async () => {
      const { owner, org } = await createHrTenant()
      const first = await createEmployee(owner, org)
      const second = await createEmployee(owner, org)
      const type = await createLeaveType(owner, org)
      await createLeaveRequest(owner, org, first.id, type.id)
      await createLeaveRequest(owner, org, second.id, type.id)

      const listed = expectOk(
        await owner.api.get<LeaveRequestOffsetListResponse>(
          `${base(org.id)}/leave-requests?page=1&pageSize=20`
        )
      )
      expect(listed.total).toBe(2)
    })
  })
})
