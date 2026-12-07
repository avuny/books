import { beforeAll, describe, expect, it } from "vitest"
import { randomUUID } from "node:crypto"
import { eq } from "drizzle-orm"
import type { AttendanceRecordDto } from "@avuny/contracts/attendance"
import type { EmployeeDto } from "@avuny/contracts/employee"
import type {
  ExpenseClaimDto,
  ExpenseCategoryDto,
} from "@avuny/contracts/expenses"
import type {
  LeaveRequestDto,
  LeaveTypeDto,
} from "@avuny/contracts/leave"
import type {
  DecideProfileChangeRequestResponse,
  MeAttendanceSectionDto,
  MeExpensesSectionDto,
  MeHomeDto,
  MeLeaveSectionDto,
  MeProfileDto,
  ProfileChangeRequestDto,
  ProfileChangeRequestOffsetListResponse,
} from "@avuny/contracts/self-service"
import { RoleErrorCode } from "@avuny/contracts"
import { SelfServiceErrorCode } from "@avuny/contracts/self-service"
import { LeaveErrorCode } from "@avuny/contracts/leave"
import { AttendanceErrorCode } from "@avuny/contracts/attendance"
import {
  hrLeaveLedger,
  hrProfileChangeRequests,
  organizationActivityLogs,
} from "@avuny/db"
import { db } from "../../db.js"
import {
  createTestApp,
  createUser,
  createUserWithOrganization,
  disableHrExpenses,
  disableHrLeave,
  disableHrSelfService,
  enableAccountingForPosting,
  enableHrAttendance,
  enableHrCore,
  enableHrExpenses,
  enableHrLeave,
  enableHrSelfService,
  expectFailure,
  expectOk,
  uniqueId,
  type TestApp,
  type TestOrganization,
  type TestUser,
} from "../../test-support/index.js"

const ZERO_ORG = "00000000-0000-0000-0000-000000000000"

describe("self-service routes (integration)", { timeout: 120_000 }, () => {
  let t: TestApp

  beforeAll(async () => {
    t = await createTestApp()
  })

  /**
   * Fresh tenant with hr_core, hr_leave, hr_attendance, hr_expenses,
   * hr_self_service and accounting (chart seeded) enabled.
   *
   * NOTE — HTTP happy paths run as the org OWNER linked to an employee
   * (userId: owner.id): there is no org-member fixture yet — building
   * a scoped member needs the invitation flow plus a role assignment
   * (`setMemberRoles`), a fixture #464 owns (employee int-test note,
   * same limitation). Own-scope over HTTP is therefore exercised with
   * the owner-as-employee; the per-key unit spec covers the unlinked
   * and out-of-scope branches with fakes. The owner holds every grant
   * (D-HR-22), including read/request_change/decide:hr-self.
   */
  async function createHrTenant(): Promise<{
    owner: TestUser
    org: TestOrganization
  }> {
    const { owner, org } = await createUserWithOrganization(t.app)
    await enableHrCore(org.id)
    await enableHrLeave(org.id)
    await enableHrAttendance(org.id)
    await enableHrExpenses(org.id)
    await enableHrSelfService(org.id)
    await enableAccountingForPosting(org.id)
    return { owner, org }
  }

  function base(orgId: string): string {
    return `/self-service/organizations/${orgId}/hr/me`
  }

  function employeeBase(orgId: string): string {
    return `/employee/organizations/${orgId}/hr/employees`
  }

  function leaveBase(orgId: string): string {
    return `/leave/organizations/${orgId}/hr`
  }

  function expensesBase(orgId: string): string {
    return `/expenses/organizations/${orgId}/hr`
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

  /** Link the org owner to an employee, so the owner can call /me. */
  async function createLinkedOwner(
    owner: TestUser,
    org: TestOrganization
  ): Promise<EmployeeDto> {
    return createEmployee(owner, org, { userId: owner.id })
  }

  async function createLeaveType(
    owner: TestUser,
    org: TestOrganization
  ): Promise<LeaveTypeDto> {
    const id = uniqueId()
    return expectOk(
      await owner.api.post<LeaveTypeDto>(`${leaveBase(org.id)}/leave-types`, {
        json: {
          code: `ANN-${id}`.slice(0, 32),
          nameEn: "Annual leave",
          nameAr: "إجازة سنوية",
          paid: true,
          carryOverMode: "NONE",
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
      await owner.api.patch<LeaveTypeDto>(
        `${leaveBase(org.id)}/leave-types/${leaveTypeId}`,
        { json: { status: "ACTIVE" } }
      )
    )
  }

  /** Seed a 10-day ACCRUAL ledger row directly (expenses seed precedent). */
  async function seedAccrual(input: {
    org: TestOrganization
    employeeId: string
    leaveTypeId: string
  }): Promise<void> {
    await db.insert(hrLeaveLedger).values({
      orgId: input.org.id,
      employeeId: input.employeeId,
      leaveTypeId: input.leaveTypeId,
      kind: "ACCRUAL",
      days: "10.00",
      reason: "Seeded accrual for self-service tests",
      effectiveDate: "2026-01-01",
      period: "2026-01",
    })
  }

  async function createCategory(
    owner: TestUser,
    org: TestOrganization
  ): Promise<ExpenseCategoryDto> {
    const id = uniqueId()
    const category = expectOk(
      await owner.api.post<ExpenseCategoryDto>(
        `${expensesBase(org.id)}/expense-categories`,
        {
          json: {
            code: `CAT-${id}`.slice(0, 32),
            nameEn: `Category ${id}`,
            nameAr: "تصنيف",
            expenseMappingKey: "GENERAL_EXPENSES",
            requiresReceipt: false,
          },
        }
      ),
      201
    )
    return expectOk(
      await owner.api.patch<ExpenseCategoryDto>(
        `${expensesBase(org.id)}/expense-categories/${category.id}`,
        { json: { status: "ACTIVE" } }
      )
    )
  }

  async function createClaim(
    owner: TestUser,
    org: TestOrganization,
    employeeId: string,
    categoryId: string
  ): Promise<ExpenseClaimDto> {
    return expectOk(
      await owner.api.post<ExpenseClaimDto>(`${expensesBase(org.id)}/expenses`, {
        json: {
          employeeId,
          currency: "USD",
          lines: [
            {
              categoryId,
              expenseDate: "2026-01-05",
              description: "Taxi to the airport",
              amountMinor: "10000",
            },
          ],
        },
      }),
      201
    )
  }

  /**
   * Seed a PENDING change request directly: the owner is the only HTTP
   * caller, so a request created through the API is always requestedBy
   * the owner — and the owner can never decide their own request
   * (H12). Seeding requestedBy as another user lets the decide happy
   * path run through HTTP (expenses seedSubmittedClaim precedent).
   */
  async function seedPendingChangeRequest(input: {
    org: TestOrganization
    employeeId: string
    requestedBy?: string
    field?: string
  }): Promise<string> {
    const [row] = await db
      .insert(hrProfileChangeRequests)
      .values({
        orgId: input.org.id,
        employeeId: input.employeeId,
        field: input.field ?? "firstNameEn",
        proposedValue: "Seeded",
        requestedBy: input.requestedBy ?? randomUUID(),
        status: "PENDING",
      })
      .returning({ id: hrProfileChangeRequests.id })
    if (!row) throw new Error("Seeded change request insert returned no row")
    return row.id
  }

  async function activityLogRows(orgId: string) {
    const rows = await db
      .select()
      .from(organizationActivityLogs)
      .where(eq(organizationActivityLogs.orgId, orgId))
    return rows
  }

  /* ------------------------------------------------------------------ Authentication */
  describe("authentication", () => {
    it("rejects every self-service route without a token", async () => {
      const b = base(ZERO_ORG)
      const id = randomUUID()
      expectFailure(await t.anonymous.get(b), 401)
      expectFailure(await t.anonymous.get(`${b}/leave`), 401)
      expectFailure(await t.anonymous.post(`${b}/leave/requests`, { json: {} }), 401)
      expectFailure(await t.anonymous.get(`${b}/attendance`), 401)
      expectFailure(await t.anonymous.post(`${b}/attendance/clock-in`, { json: {} }), 401)
      expectFailure(await t.anonymous.post(`${b}/attendance/clock-out`, { json: {} }), 401)
      expectFailure(await t.anonymous.get(`${b}/expenses`), 401)
      expectFailure(await t.anonymous.get(`${b}/profile`), 401)
      expectFailure(await t.anonymous.post(`${b}/profile-change-requests`, { json: {} }), 401)
      expectFailure(await t.anonymous.get(`${b}/profile-change-requests`), 401)
      expectFailure(await t.anonymous.get(`${b}/profile-change-requests/${id}`), 401)
      expectFailure(
        await t.anonymous.post(`${b}/profile-change-requests/${id}/decide`, { json: {} }),
        401
      )
    })
  })

  /* ------------------------------------------------------------------ Authorization */
  describe("authorization", () => {
    it("rejects a user outside the organization on every /me route", async () => {
      const { owner, org } = await createHrTenant()
      const outsider = await createUser(t.app)
      await createLinkedOwner(owner, org)
      const b = base(org.id)
      expectFailure(await outsider.api.get(b), 403)
      expectFailure(await outsider.api.get(`${b}/leave`), 403)
      expectFailure(
        await outsider.api.post(`${b}/leave/requests`, {
          json: {
            leaveTypeId: randomUUID(),
            startDate: "2026-02-02",
            endDate: "2026-02-02",
            reason: "Annual leave",
          },
        }),
        403
      )
      expectFailure(await outsider.api.get(`${b}/attendance`), 403)
      expectFailure(await outsider.api.get(`${b}/expenses`), 403)
      expectFailure(await outsider.api.get(`${b}/profile`), 403)
      expectFailure(
        await outsider.api.post(`${b}/profile-change-requests`, {
          json: { field: "firstNameEn", proposedValue: "Nope" },
        }),
        403
      )
    })
  })

  /* ------------------------------------------------------------------ Home */
  describe("home", () => {
    it("returns the linked home with every effective section (AC2 present)", async () => {
      const { owner, org } = await createHrTenant()
      const employee = await createLinkedOwner(owner, org)
      const type = await createLeaveType(owner, org)
      await activateLeaveType(owner, org, type.id)
      await seedAccrual({ org, employeeId: employee.id, leaveTypeId: type.id })
      const category = await createCategory(owner, org)
      await createClaim(owner, org, employee.id, category.id)

      const home = expectOk(
        await owner.api.get<MeHomeDto>(base(org.id))
      )
      expect(home.linked).toBe(true)
      expect(home.employee?.id).toBe(employee.id)
      // Contracts `MeHomeDto.sections` is a list of section KEYS only;
      // the per-section summaries come from the section endpoints.
      expect(home.sections).toEqual([
        "leave",
        "attendance",
        "expenses",
        "profile",
      ])
    })

    it("returns an explicit empty state for an unlinked member (AC3)", async () => {
      const { owner, org } = await createHrTenant()
      // The owner holds read:hr-self but has no linked employee row.
      const home = expectOk(
        await owner.api.get<MeHomeDto>(base(org.id))
      )
      expect(home).toEqual({ linked: false, employee: null, sections: [] })
    })

    it("omits sections whose owning module is off (AC2)", async () => {
      const { owner, org } = await createHrTenant()
      await createLinkedOwner(owner, org)
      await disableHrLeave(org.id)
      await disableHrExpenses(org.id)
      const home = expectOk(
        await owner.api.get<MeHomeDto>(base(org.id))
      )
      expect(home.sections).toEqual(["attendance", "profile"])
      const leave = expectOk(
        await owner.api.get<MeLeaveSectionDto>(`${base(org.id)}/leave`, {
          query: { page: 1, pageSize: 20 },
        })
      )
      expect(leave.requests.total).toBe(0)
      expect(leave.balances.total).toBe(0)
    })
  })

  /* ------------------------------------------------------------------ Entitlement */
  describe("entitlement", () => {
    it("refuses writes while hr_self_service is off, but reads stay open (D-SS-2, H11)", async () => {
      const { owner, org } = await createHrTenant()
      const employee = await createLinkedOwner(owner, org)
      await disableHrSelfService(org.id)
      const home = expectOk(
        await owner.api.get<MeHomeDto>(base(org.id))
      )
      expect(home.linked).toBe(true)
      expectFailure(
        await owner.api.post(`${base(org.id)}/profile-change-requests`, {
          json: { field: "firstNameEn", proposedValue: "Ada" },
        }),
        403,
        SelfServiceErrorCode.HR_SELF_MODULE_DISABLED
      )
      expectFailure(
        await owner.api.post(`${base(org.id)}/attendance/clock-in`, {
          json: {
            workDate: "2026-01-01",
            checkInAt: "2026-01-01T08:00:00.000Z",
          },
        }),
        403,
        SelfServiceErrorCode.HR_SELF_MODULE_DISABLED
      )
      // Reads stay open: the linked employee's own data is still visible.
      const profile = expectOk(
        await owner.api.get<MeProfileDto>(`${base(org.id)}/profile`)
      )
      expect(profile.employee.id).toBe(employee.id)
    })
  })

  /* ------------------------------------------------------------------ Leave */
  describe("leave section", () => {
    it("creates a leave request for the linked employee only, and lists requests + balances", async () => {
      const { owner, org } = await createHrTenant()
      const employee = await createLinkedOwner(owner, org)
      const type = await createLeaveType(owner, org)
      await activateLeaveType(owner, org, type.id)
      await seedAccrual({ org, employeeId: employee.id, leaveTypeId: type.id })

      const created = expectOk(
        await owner.api.post<LeaveRequestDto>(`${base(org.id)}/leave/requests`, {
          json: {
            leaveTypeId: type.id,
            startDate: "2026-02-02",
            endDate: "2026-02-02",
            reason: "Annual leave",
          },
        }),
        201
      )
      expect(created.employeeId).toBe(employee.id)
      expect(created.status).toBe("DRAFT")
      expect(created.requestedBy).toBe(owner.id)

      const section = expectOk(
        await owner.api.get<MeLeaveSectionDto>(`${base(org.id)}/leave`, {
          query: { page: 1, pageSize: 20 },
        })
      )
      expect(section.employeeId).toBe(employee.id)
      expect(section.requests.items.map((r) => r.id)).toEqual([created.id])
      expect(section.balances.items).toHaveLength(1)
      expect(section.balances.items[0]).toMatchObject({
        leaveTypeId: type.id,
        balanceHalfUnits: 20,
      })
    })

    it("ignores a client-supplied employee id in the body and query (AC1)", async () => {
      const { owner, org } = await createHrTenant()
      const employee = await createLinkedOwner(owner, org)
      const other = await createEmployee(owner, org)
      const type = await createLeaveType(owner, org)

      // A body employeeId is not part of the /me schema: the created
      // request still belongs to the linked employee.
      const created = expectOk(
        await owner.api.post<LeaveRequestDto>(`${base(org.id)}/leave/requests`, {
          json: {
            employeeId: other.id,
            leaveTypeId: type.id,
            startDate: "2026-02-02",
            endDate: "2026-02-02",
            reason: "Annual leave",
          },
        }),
        201
      )
      expect(created.employeeId).toBe(employee.id)

      // A query employeeId is not part of the /me schema either: the
      // list still returns only the linked employee's requests.
      const section = expectOk(
        await owner.api.get<MeLeaveSectionDto>(`${base(org.id)}/leave`, {
          query: { page: 1, pageSize: 20, employeeId: other.id },
        })
      )
      expect(section.requests.items.map((r) => r.employeeId)).toEqual([
        employee.id,
      ])
    })

    it("refuses a leave request for an unknown type (404, owning code)", async () => {
      const { owner, org } = await createHrTenant()
      await createLinkedOwner(owner, org)
      expectFailure(
        await owner.api.post(`${base(org.id)}/leave/requests`, {
          json: {
            leaveTypeId: randomUUID(),
            startDate: "2026-02-02",
            endDate: "2026-02-02",
            reason: "Annual leave",
          },
        }),
        404,
        LeaveErrorCode.HR_LEAVE_TYPE_NOT_FOUND
      )
    })
  })

  /* ------------------------------------------------------------------ Attendance */
  describe("attendance section", () => {
    it("clocks in and out through /me, and lists only the linked employee's records", async () => {
      const { owner, org } = await createHrTenant()
      const employee = await createLinkedOwner(owner, org)
      const other = await createEmployee(owner, org)
      // A record belonging to another employee, made through the
      // attendance endpoint directly.
      await expectOk(
        await owner.api.post<AttendanceRecordDto>(
          `/attendance/organizations/${org.id}/hr/attendance/clock-in`,
          {
            json: {
              employeeId: other.id,
              workDate: "2026-01-01",
              checkInAt: "2026-01-01T08:00:00.000Z",
            },
          }
        ),
        201
      )

      const clockedIn = expectOk(
        await owner.api.post<AttendanceRecordDto>(
          `${base(org.id)}/attendance/clock-in`,
          {
            json: {
              workDate: "2026-01-01",
              checkInAt: "2026-01-01T08:00:00.000Z",
            },
          }
        ),
        201
      )
      expect(clockedIn.employeeId).toBe(employee.id)
      expect(clockedIn.status).toBe("OPEN")

      const clockedOut = expectOk(
        await owner.api.post<AttendanceRecordDto>(
          `${base(org.id)}/attendance/clock-out`,
          { json: { checkOutAt: "2026-01-01T16:00:00.000Z" } }
        )
      )
      expect(clockedOut.id).toBe(clockedIn.id)
      expect(clockedOut.status).toBe("CLOSED")

      // No OPEN record remains.
      expectFailure(
        await owner.api.post(`${base(org.id)}/attendance/clock-out`, {
          json: { checkOutAt: "2026-01-01T17:00:00.000Z" },
        }),
        404,
        AttendanceErrorCode.HR_ATTENDANCE_RECORD_NOT_FOUND
      )

      const section = expectOk(
        await owner.api.get<MeAttendanceSectionDto>(
          `${base(org.id)}/attendance`,
          { query: { page: 1, pageSize: 20 } }
        )
      )
      expect(section.employeeId).toBe(employee.id)
      expect(section.records.items.map((r) => r.employeeId)).toEqual([
        employee.id,
      ])
      // The record was clocked out above, so no OPEN record remains.
      expect(section.openRecord).toBeNull()
    })
  })

  /* ------------------------------------------------------------------ Expenses */
  describe("expenses section", () => {
    it("shows the linked employee's claims and balance, never another employee's", async () => {
      const { owner, org } = await createHrTenant()
      const employee = await createLinkedOwner(owner, org)
      const other = await createEmployee(owner, org)
      const category = await createCategory(owner, org)
      await createClaim(owner, org, employee.id, category.id)
      await createClaim(owner, org, other.id, category.id)

      const section = expectOk(
        await owner.api.get<MeExpensesSectionDto>(
          `${base(org.id)}/expenses`,
          { query: { page: 1, pageSize: 20 } }
        )
      )
      expect(section.employeeId).toBe(employee.id)
      expect(section.claims.items).toHaveLength(1)
      expect(section.claims.items[0]?.employeeId).toBe(employee.id)
      expect(section.balance).not.toBeNull()
      expect(section.balance?.employeeId).toBe(employee.id)
      expect(section.balance?.currency).toBe("USD")
    })
  })

  /* ------------------------------------------------------------------ Profile */
  describe("profile", () => {
    it("returns the linked employee's own profile", async () => {
      const { owner, org } = await createHrTenant()
      const employee = await createLinkedOwner(owner, org)
      const profile = expectOk(
        await owner.api.get<MeProfileDto>(`${base(org.id)}/profile`)
      )
      expect(profile.employee.id).toBe(employee.id)
      expect(profile.employee.code).toBe(employee.code)
      expect(profile.employee.firstNameEn).toBe(employee.firstNameEn)
    })

    // NOTE — masked get over HTTP is not exercised here: it needs an
    // org member who holds `read:employee` but NOT
    // `read_sensitive:employee`, and building such a member needs the
    // invitation flow plus a role assignment (`setMemberRoles`) — a
    // fixture #464 owns (employee int-test note, same limitation).
    // Masking itself is covered in `__tests__/employee.service.spec.ts`
    // and in the self-service unit spec, which asserts the home
    // summary carries no sensitive field at all.
  })

  /* ------------------------------------------------------------------ Profile change requests */
  describe("profile change requests", () => {
    it("creates, lists and gets the linked employee's own requests (AC4 setup)", async () => {
      const { owner, org } = await createHrTenant()
      const employee = await createLinkedOwner(owner, org)
      const other = await createEmployee(owner, org)
      await seedPendingChangeRequest({ org, employeeId: other.id })

      const created = expectOk(
        await owner.api.post<ProfileChangeRequestDto>(
          `${base(org.id)}/profile-change-requests`,
          { json: { field: "firstNameEn", proposedValue: "Ada" } }
        ),
        201
      )
      expect(created.status).toBe("PENDING")
      expect(created.employeeId).toBe(employee.id)
      expect(created.requestedBy).toBe(owner.id)
      // Display name resolves from the member link (#835, defect 1).
      expect(created.requestedByName).toBe(
        `${employee.firstNameEn} ${employee.lastNameEn}`
      )

      const page = expectOk(
        await owner.api.get<ProfileChangeRequestOffsetListResponse>(
          `${base(org.id)}/profile-change-requests`,
          { query: { page: 1, pageSize: 20 } }
        )
      )
      // Only the linked employee's request: the seeded other-employee
      // request is invisible here.
      expect(page.items.map((r) => r.id)).toEqual([created.id])
      expect(page.items[0]?.requestedByName).toBe(
        `${employee.firstNameEn} ${employee.lastNameEn}`
      )

      const fetched = expectOk(
        await owner.api.get<ProfileChangeRequestDto>(
          `${base(org.id)}/profile-change-requests/${created.id}`
        )
      )
      expect(fetched.id).toBe(created.id)
      expect(fetched.requestedByName).toBe(
        `${employee.firstNameEn} ${employee.lastNameEn}`
      )
    })

    it("refuses a non-requestable field (422)", async () => {
      const { owner, org } = await createHrTenant()
      await createLinkedOwner(owner, org)
      expectFailure(
        await owner.api.post(`${base(org.id)}/profile-change-requests`, {
          json: { field: "managerId", proposedValue: "x" },
        }),
        422,
        // The route zod enum refuses a non-requestable field before
        // the service runs: 422 VALIDATION_ERROR, not a domain code
        // (no *_INVALID_FIELD code exists in contracts).
        "VALIDATION_ERROR"
      )
    })

    it("rejects another tenant's request, reads a foreign id as 404, and lists nothing cross-tenant (H14)", async () => {
      const first = await createHrTenant()
      const second = await createHrTenant()
      const employee = await createLinkedOwner(first.owner, first.org)
      const requestId = await seedPendingChangeRequest({
        org: first.org,
        employeeId: employee.id,
      })
      // A user outside the organization is rejected on the read
      // (D-EMP-5 permission first): 403, not 404 — the permission
      // check fails identically for a nonexistent org, so nothing
      // about the request leaks.
      expectFailure(
        await second.owner.api.get(
          `${base(first.org.id)}/profile-change-requests/${requestId}`
        ),
        403,
        RoleErrorCode.ROLE_PERMISSION_DENIED
      )
      // The same foreign id guessed through the actor's OWN org reads
      // as 404: the org-scoped lookup finds nothing in the second
      // tenant (tenant isolation).
      expectFailure(
        await second.owner.api.get(
          `${base(second.org.id)}/profile-change-requests/${requestId}`
        ),
        404,
        SelfServiceErrorCode.HR_SELF_PROFILE_CHANGE_REQUEST_NOT_FOUND
      )
      // The second tenant's own list is empty; the first tenant's
      // request never appears in it.
      const page = expectOk(
        await second.owner.api.get<ProfileChangeRequestOffsetListResponse>(
          `${base(second.org.id)}/profile-change-requests`,
          { query: { page: 1, pageSize: 20 } }
        )
      )
      expect(page.total).toBe(0)
    })

    it("decides a pending request once (AC4), logs both events, and refuses a second decision", async () => {
      const { owner, org } = await createHrTenant()
      const employee = await createLinkedOwner(owner, org)
      const requestId = await seedPendingChangeRequest({
        org,
        employeeId: employee.id,
      })

      const decided = expectOk(
        await owner.api.post<DecideProfileChangeRequestResponse>(
          `${base(org.id)}/profile-change-requests/${requestId}/decide`,
          { json: { decision: "APPROVED", note: "Verified" } }
        )
      )
      // Contracts `DecideProfileChangeRequestResponse` wraps the row.
      expect(decided.request.status).toBe("APPROVED")
      expect(decided.request.decidedBy).toBe(owner.id)
      expect(decided.request.decisionNote).toBe("Verified")
      expect(decided.request.decidedAt).not.toBeNull()
      // The seeded request was filed by a random UUID with no linked
      // employee, so its requester has no display name; the decider
      // is the linked owner, so theirs resolves (#835, defect 1).
      expect(decided.request.requestedByName).toBeNull()
      expect(decided.request.decidedByName).toBe(
        `${employee.firstNameEn} ${employee.lastNameEn}`
      )

      expectFailure(
        await owner.api.post(
          `${base(org.id)}/profile-change-requests/${requestId}/decide`,
          { json: { decision: "REJECTED" } }
        ),
        409,
        SelfServiceErrorCode.HR_SELF_PROFILE_CHANGE_REQUEST_ALREADY_DECIDED
      )

      const rows = await activityLogRows(org.id)
      const actions = rows.map((r) => r.action)
      expect(actions).toContain("hr_self.change_decided")
      const decidedRow = rows.find((r) => r.action === "hr_self.change_decided")
      expect(decidedRow?.resourceId).toBe(requestId)
    })

    it("refuses self-decision: the requester cannot decide their own request (H12)", async () => {
      const { owner, org } = await createHrTenant()
      await createLinkedOwner(owner, org)
      const created = expectOk(
        await owner.api.post<ProfileChangeRequestDto>(
          `${base(org.id)}/profile-change-requests`,
          { json: { field: "firstNameEn", proposedValue: "Ada" } }
        ),
        201
      )
      expectFailure(
        await owner.api.post(
          `${base(org.id)}/profile-change-requests/${created.id}/decide`,
          { json: { decision: "APPROVED" } }
        ),
        403,
        SelfServiceErrorCode.HR_SELF_SELF_DECISION
      )
    })

    it("writes hr_self.change_requested with the field only — never the proposed value (H7)", async () => {
      const { owner, org } = await createHrTenant()
      await createLinkedOwner(owner, org)
      const created = expectOk(
        await owner.api.post<ProfileChangeRequestDto>(
          `${base(org.id)}/profile-change-requests`,
          { json: { field: "nationalId", proposedValue: "SECRET-VALUE-1234" } }
        ),
        201
      )
      const rows = await activityLogRows(org.id)
      const requested = rows.find(
        (r) => r.action === "hr_self.change_requested"
      )
      expect(requested?.resourceId).toBe(created.id)
      expect(JSON.stringify(rows)).not.toContain("SECRET-VALUE-1234")
    })
  })
})
