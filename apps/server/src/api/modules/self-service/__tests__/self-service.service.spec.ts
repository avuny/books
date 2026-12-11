import { describe, expect, it } from "vitest"
import { RoleErrorCode } from "@avuny/contracts"
import { SelfServiceErrorCode } from "@avuny/contracts/self-service"
import { LeaveErrorCode } from "@avuny/contracts/leave"
import { AttendanceErrorCode } from "@avuny/contracts/attendance"
import type { HrProfileChangeRequest } from "@avuny/db"
import { createSelfServiceService } from "../self-service.service.js"
import {
  createFakeSelfServiceRepository,
  makeAttendanceRecordDto,
  makeEmployeeRow,
  makeExpenseClaimDto,
  makeProfileChangeRequestRow,
  SELF_SERVICE_TEST_NOW,
  FakeActivityLog,
  FakeAttendancePort,
  FakeEmployeePort,
  FakeExpensesPort,
  FakeLeavePort,
  FakeMemberLinkResolver,
  FakeModuleGate,
  FakePermissionChecker,
} from "../testing.js"

const ACTOR = "actor-1"
const APPROVER = "actor-2"
const ORG = "org-1"

function setup(initial: { changeRequests?: HrProfileChangeRequest[] } = {}) {
  const repository = createFakeSelfServiceRepository({
    changeRequests: initial.changeRequests ?? [],
  })
  const permissions = new FakePermissionChecker()
  const activityLog = new FakeActivityLog()
  const modules = new FakeModuleGate()
  const memberLink = new FakeMemberLinkResolver()
  const leave = new FakeLeavePort()
  const attendance = new FakeAttendancePort()
  const expenses = new FakeExpensesPort()
  const employee = new FakeEmployeePort()
  const service = createSelfServiceService({
    repository,
    permissions,
    activityLog,
    modules,
    memberLink,
    leave,
    attendance,
    expenses,
    employee,
  })
  return {
    service,
    repository,
    permissions,
    activityLog,
    modules,
    memberLink,
    leave,
    attendance,
    expenses,
    employee,
  }
}

function unwrap<T, E>(res: { success: boolean; data?: T; error?: E; msg?: string }): T {
  if (!res.success) {
    throw new Error(`expected success, got ${String(res.error)}: ${res.msg ?? ""}`)
  }
  return res.data as T
}

function expectCode(
  res: { success: boolean; error?: unknown; msg?: string },
  code: string
) {
  expect(res.success).toBe(false)
  expect(res.error).toBe(code)
}

describe("self-service service", () => {
  describe("permission before module gate (D-EMP-5)", () => {
    it("returns ROLE_PERMISSION_DENIED when the permission is denied, even with the module off", async () => {
      const { service, permissions, modules } = setup()
      permissions.deny("read:hr-self")
      modules.setState("hr_self_service", "off")
      expectCode(
        await service.getMeHome(ACTOR, ORG),
        RoleErrorCode.ROLE_PERMISSION_DENIED
      )
      permissions.deny("request_change:hr-self")
      expectCode(
        await service.createProfileChangeRequest(ACTOR, ORG, {
          field: "firstNameEn",
          proposedValue: "Ada",
        }),
        RoleErrorCode.ROLE_PERMISSION_DENIED
      )
    })
  })

  describe("getMeHome", () => {
    it("returns the linked employee summary and every effective section key", async () => {
      const { service } = setup()
      const home = unwrap(await service.getMeHome(ACTOR, ORG))
      expect(home.linked).toBe(true)
      expect(home.employee?.id).toBe("employee-1")
      expect(home.employee?.code).toBe("HR-EMP-000001")
      // Contracts `MeHomeDto.sections` is a list of section KEYS only;
      // the per-section summaries come from the section endpoints.
      expect(home.sections).toEqual([
        "leave",
        "attendance",
        "expenses",
        "profile",
      ])
    })

    it("returns an explicit empty state for an unlinked member (AC3, D-SS-4)", async () => {
      const { service, memberLink } = setup()
      memberLink.setLinkedEmployee(null)
      const home = unwrap(await service.getMeHome(ACTOR, ORG))
      expect(home).toEqual({ linked: false, employee: null, sections: [] })
    })

    it("omits sections whose owning module is off (AC2, R2)", async () => {
      const { service, modules } = setup()
      modules.setState("hr_leave", "off")
      modules.setState("hr_expenses", "off")
      const home = unwrap(await service.getMeHome(ACTOR, ORG))
      expect(home.sections).toEqual(["attendance", "profile"])
    })

    it("reads stay open while hr_self_service is off (D-SS-2, H11)", async () => {
      const { service, modules } = setup()
      modules.setState("hr_self_service", "off")
      const home = unwrap(await service.getMeHome(ACTOR, ORG))
      expect(home.linked).toBe(true)
      // The profile section gates on hr_self_service itself, so it
      // vanishes while the owning sections stay readable.
      expect(home.sections).toEqual(["leave", "attendance", "expenses"])
    })

    it("carries no sensitive fields in the employee summary (D-EMP-3, H7)", async () => {
      const { service } = setup()
      const home = unwrap(await service.getMeHome(ACTOR, ORG))
      expect(home.employee).not.toHaveProperty("nationalId")
      expect(home.employee).not.toHaveProperty("birthDate")
    })
  })

  describe("listMyLeave", () => {
    it("passes only the linked employee id to the leave service", async () => {
      const { service, leave } = setup()
      const section = unwrap(
        await service.listMyLeave(ACTOR, ORG, { page: 1, pageSize: 20 })
      )
      expect(section.employeeId).toBe("employee-1")
      expect(section.requests.items).toHaveLength(1)
      expect(section.balances.items).toHaveLength(1)
      expect(
        leave.calls.every((c) => c.employeeId === "employee-1")
      ).toBe(true)
    })

    it("answers an empty section for an unlinked member and when hr_leave is off", async () => {
      const { service, memberLink, modules } = setup()
      memberLink.setLinkedEmployee(null)
      const unlinked = unwrap(
        await service.listMyLeave(ACTOR, ORG, { page: 1, pageSize: 20 })
      )
      expect(unlinked.requests.total).toBe(0)
      expect(unlinked.balances.total).toBe(0)
      memberLink.setLinkedEmployee(makeEmployeeRow())
      modules.setState("hr_leave", "off")
      const off = unwrap(
        await service.listMyLeave(ACTOR, ORG, { page: 1, pageSize: 20 })
      )
      expect(off.requests.total).toBe(0)
      expect(off.balances.total).toBe(0)
    })
  })

  describe("createMyLeaveRequest", () => {
    it("delegates with the linked employee id only", async () => {
      const { service, leave } = setup()
      const created = unwrap(
        await service.createMyLeaveRequest(ACTOR, ORG, {
          leaveTypeId: "leave-type-1",
          startDate: "2026-02-02",
          endDate: "2026-02-02",
          startHalfDay: false,
          endHalfDay: false,
          reason: "Annual leave",
        })
      )
      expect(created.employeeId).toBe("employee-1")
      expect(created.requestedBy).toBe(ACTOR)
      expect(
        leave.calls.some(
          (c) =>
            c.method === "createLeaveRequest" && c.employeeId === "employee-1"
        )
      ).toBe(true)
    })

    it("refuses without a link (404) and while hr_self_service is off (403)", async () => {
      const { service, memberLink, modules } = setup()
      memberLink.setLinkedEmployee(null)
      expectCode(
        await service.createMyLeaveRequest(ACTOR, ORG, {
          leaveTypeId: "leave-type-1",
          startDate: "2026-02-02",
          endDate: "2026-02-02",
          startHalfDay: false,
          endHalfDay: false,
          reason: "Annual leave",
        }),
        SelfServiceErrorCode.HR_SELF_EMPLOYEE_NOT_LINKED
      )
      memberLink.setLinkedEmployee(makeEmployeeRow())
      modules.setState("hr_self_service", "off")
      expectCode(
        await service.createMyLeaveRequest(ACTOR, ORG, {
          leaveTypeId: "leave-type-1",
          startDate: "2026-02-02",
          endDate: "2026-02-02",
          startHalfDay: false,
          endHalfDay: false,
          reason: "Annual leave",
        }),
        SelfServiceErrorCode.HR_SELF_MODULE_DISABLED
      )
    })

    it("surfaces an owning-service failure with its own code, unchanged", async () => {
      const { service, leave } = setup()
      leave.failNextWith(LeaveErrorCode.HR_LEAVE_REQUEST_OVERLAP)
      expectCode(
        await service.createMyLeaveRequest(ACTOR, ORG, {
          leaveTypeId: "leave-type-1",
          startDate: "2026-02-02",
          endDate: "2026-02-02",
          startHalfDay: false,
          endHalfDay: false,
          reason: "Annual leave",
        }),
        LeaveErrorCode.HR_LEAVE_REQUEST_OVERLAP
      )
    })
  })

  describe("attendance", () => {
    it("lists only the linked employee's records", async () => {
      const { service, attendance } = setup()
      attendance.records.push(
        makeAttendanceRecordDto({
          id: "attendance-record-2",
          employeeId: "employee-2",
        })
      )
      const section = unwrap(
        await service.listMyAttendance(ACTOR, ORG, { page: 1, pageSize: 20 })
      )
      expect(section.employeeId).toBe("employee-1")
      expect(section.records.items).toHaveLength(1)
      expect(section.records.items[0]?.employeeId).toBe("employee-1")
      expect(section.openRecord?.id).toBe("attendance-record-1")
    })

    it("clocks in through the attendance service with the linked id", async () => {
      const { service, attendance } = setup()
      const record = unwrap(
        await service.clockInForMe(ACTOR, ORG, {
          workDate: "2026-01-02",
          checkInAt: "2026-01-02T08:00:00.000Z",
          source: "WEB",
        })
      )
      expect(record.employeeId).toBe("employee-1")
      expect(record.status).toBe("OPEN")
      expect(
        attendance.calls.some(
          (c) => c.method === "clockIn" && c.employeeId === "employee-1"
        )
      ).toBe(true)
    })

    it("clocks out the open record and refuses when there is none", async () => {
      const { service, attendance } = setup()
      const closed = unwrap(
        await service.clockOutForMe(ACTOR, ORG, {
          checkOutAt: "2026-01-01T16:00:00.000Z",
        })
      )
      expect(closed.status).toBe("CLOSED")
      expect(closed.checkOutAt).toBe("2026-01-01T16:00:00.000Z")
      expect(
        attendance.calls.some(
          (c) => c.method === "clockOut" && c.recordId === "attendance-record-1"
        )
      ).toBe(true)
      // No OPEN record remains.
      expectCode(
        await service.clockOutForMe(ACTOR, ORG, {
          checkOutAt: "2026-01-01T17:00:00.000Z",
        }),
        AttendanceErrorCode.HR_ATTENDANCE_RECORD_NOT_FOUND
      )
    })

    it("refuses clock-in without a link (404)", async () => {
      const { service, memberLink } = setup()
      memberLink.setLinkedEmployee(null)
      expectCode(
        await service.clockInForMe(ACTOR, ORG, {
          workDate: "2026-01-02",
          checkInAt: "2026-01-02T08:00:00.000Z",
          source: "WEB",
        }),
        SelfServiceErrorCode.HR_SELF_EMPLOYEE_NOT_LINKED
      )
    })
  })

  describe("listMyExpenses", () => {
    it("returns the linked employee's claims and balance", async () => {
      const { service, expenses } = setup()
      expenses.claims.push(
        makeExpenseClaimDto({ id: "expense-claim-2", employeeId: "employee-2" })
      )
      const section = unwrap(
        await service.listMyExpenses(ACTOR, ORG, { page: 1, pageSize: 20 })
      )
      expect(section.employeeId).toBe("employee-1")
      expect(section.claims.items).toHaveLength(1)
      expect(section.balance?.employeeId).toBe("employee-1")
    })

    it("answers an empty section for an unlinked member (balance null, not an error)", async () => {
      const { service, memberLink } = setup()
      memberLink.setLinkedEmployee(null)
      const section = unwrap(
        await service.listMyExpenses(ACTOR, ORG, { page: 1, pageSize: 20 })
      )
      expect(section.claims.total).toBe(0)
      expect(section.balance).toBeNull()
    })
  })

  describe("getMyProfile", () => {
    it("returns the owning service's (masked) profile for the linked id", async () => {
      const { service, employee } = setup()
      const profile = unwrap(await service.getMyProfile(ACTOR, ORG))
      expect(profile.employee.id).toBe("employee-1")
      expect(profile.employee.birthDate).toBeNull()
      expect(employee.calls).toEqual([
        { method: "get", id: "employee-1" },
      ])
    })

    it("refuses without a link (404)", async () => {
      const { service, memberLink } = setup()
      memberLink.setLinkedEmployee(null)
      expectCode(
        await service.getMyProfile(ACTOR, ORG),
        SelfServiceErrorCode.HR_SELF_EMPLOYEE_NOT_LINKED
      )
    })
  })

  describe("profile change requests", () => {
    const createInput = {
      field: "firstNameEn" as const,
      proposedValue: "Ada",
    }

    it("creates a PENDING request and logs hr_self.change_requested without the proposed value", async () => {
      const { service, activityLog } = setup()
      const created = unwrap(
        await service.createProfileChangeRequest(ACTOR, ORG, createInput)
      )
      expect(created.status).toBe("PENDING")
      expect(created.employeeId).toBe("employee-1")
      expect(created.requestedBy).toBe(ACTOR)
      // Display name resolves from the member link (#835, defect 1):
      // the fake's linked employee is Ada Lovelace.
      expect(created.requestedByName).toBe("Ada Lovelace")
      expect(activityLog.entries).toHaveLength(1)
      expect(activityLog.entries[0]).toMatchObject({
        action: "hr_self.change_requested",
        resourceId: created.id,
        metadata: { field: "firstNameEn" },
      })
      expect(JSON.stringify(activityLog.entries[0])).not.toContain("Ada")
    })

    it("refuses a field outside the allow-list (403 service backstop)", async () => {
      const { service } = setup()
      expectCode(
        await service.createProfileChangeRequest(ACTOR, ORG, {
          // @ts-expect-error deliberate: a non-requestable field
          field: "managerId",
          proposedValue: "employee-2",
        }),
        SelfServiceErrorCode.HR_SELF_FORBIDDEN
      )
    })

    it("lists only the linked employee's requests", async () => {
      const { service } = setup({
        changeRequests: [
          makeProfileChangeRequestRow(),
          makeProfileChangeRequestRow({
            id: "profile-change-request-2",
            employeeId: "employee-2",
            requestedBy: "actor-9",
          }),
        ],
      })
      const page = unwrap(
        await service.listMyProfileChangeRequests(ACTOR, ORG, {
          page: 1,
          pageSize: 20,
        })
      )
      expect(page.items).toHaveLength(1)
      expect(page.items[0]?.id).toBe("profile-change-request-1")
      expect(page.items[0]?.requestedByName).toBe("Ada Lovelace")
    })

    it("reads another employee's request as 404, never leaking existence (R4)", async () => {
      const { service, permissions } = setup({
        changeRequests: [
          makeProfileChangeRequestRow({
            id: "profile-change-request-2",
            employeeId: "employee-2",
            requestedBy: "actor-9",
          }),
        ],
      })
      // The fake grants every permission unless denied, so the probe
      // actor would hold decide:hr-self — and a decide holder may read
      // any request in the org (AC4 owner-approve journey, next test).
      // Deny decide here so the probe exercises the own-scope path:
      // another employee's request must read as 404.
      permissions.deny("decide:hr-self")
      expectCode(
        await service.getMyProfileChangeRequest(
          ACTOR,
          ORG,
          "profile-change-request-2"
        ),
        SelfServiceErrorCode.HR_SELF_PROFILE_CHANGE_REQUEST_NOT_FOUND
      )
    })

    it("lets a decide:hr-self holder read any request in the org (AC4 owner-approve journey)", async () => {
      const { service } = setup({
        changeRequests: [makeProfileChangeRequestRow()],
      })
      const read = unwrap(
        await service.getMyProfileChangeRequest(
          APPROVER,
          ORG,
          "profile-change-request-1"
        )
      )
      expect(read.id).toBe("profile-change-request-1")
      expect(read.field).toBe("firstNameEn")
      expect(read.requestedByName).toBe("Ada Lovelace")
    })

    it("lets an HR approver decide, recording decidedBy/decidedAt and the event (AC4)", async () => {
      const { service, activityLog } = setup({
        changeRequests: [makeProfileChangeRequestRow()],
      })
      const decided = unwrap(
        await service.decideProfileChangeRequest(
          APPROVER,
          ORG,
          "profile-change-request-1",
          { decision: "APPROVED", note: "Verified against HR file" }
        )
      )
      // Contracts `DecideProfileChangeRequestResponse` wraps the row.
      expect(decided.request.status).toBe("APPROVED")
      expect(decided.request.decidedBy).toBe(APPROVER)
      // The fake resolves every member id to the single linked
      // employee, so both names read "Ada Lovelace" here; that the
      // RIGHT name resolves for the RIGHT member is proven by the
      // integration test (real DB, distinct linked employees).
      expect(decided.request.requestedByName).toBe("Ada Lovelace")
      expect(decided.request.decidedByName).toBe("Ada Lovelace")
      expect(decided.request.decisionNote).toBe("Verified against HR file")
      expect(decided.request.decidedAt).not.toBeNull()
      expect(activityLog.entries).toHaveLength(1)
      expect(activityLog.entries[0]).toMatchObject({
        action: "hr_self.change_decided",
        resourceId: "profile-change-request-1",
        metadata: { field: "firstNameEn", decision: "APPROVED" },
      })
    })

    it("resolves unlinked members to null display names, never a UUID (defect 1)", async () => {
      const { service, memberLink } = setup({
        changeRequests: [makeProfileChangeRequestRow()],
      })
      // No linked employee at all: the requester and the decider both
      // resolve to null, and the UI shows an em dash for each. Decide
      // needs no member link (it is not own-scope), so it still runs.
      memberLink.setLinkedEmployee(null)
      const decided = unwrap(
        await service.decideProfileChangeRequest(
          APPROVER,
          ORG,
          "profile-change-request-1",
          { decision: "APPROVED", note: "Verified against HR file" }
        )
      )
      expect(decided.request.requestedByName).toBeNull()
      expect(decided.request.decidedByName).toBeNull()
    })

    it("refuses self-decision (H12, 403)", async () => {
      const { service } = setup({
        changeRequests: [makeProfileChangeRequestRow()],
      })
      expectCode(
        await service.decideProfileChangeRequest(
          ACTOR,
          ORG,
          "profile-change-request-1",
          { decision: "APPROVED" }
        ),
        SelfServiceErrorCode.HR_SELF_SELF_DECISION
      )
    })

    it("refuses a second decision (409 ALREADY_DECIDED) and a DRAFT decision (409 INVALID_STATE)", async () => {
      const { service } = setup({
        changeRequests: [
          makeProfileChangeRequestRow({
            id: "profile-change-request-decided",
            status: "APPROVED",
            decidedBy: APPROVER,
            decidedAt: SELF_SERVICE_TEST_NOW,
          }),
          makeProfileChangeRequestRow({
            id: "profile-change-request-draft",
            status: "DRAFT",
          }),
        ],
      })
      expectCode(
        await service.decideProfileChangeRequest(
          APPROVER,
          ORG,
          "profile-change-request-decided",
          { decision: "REJECTED" }
        ),
        SelfServiceErrorCode.HR_SELF_PROFILE_CHANGE_REQUEST_ALREADY_DECIDED
      )
      expectCode(
        await service.decideProfileChangeRequest(
          APPROVER,
          ORG,
          "profile-change-request-draft",
          { decision: "APPROVED" }
        ),
        SelfServiceErrorCode.HR_SELF_PROFILE_CHANGE_REQUEST_INVALID_STATE
      )
    })

    it("refuses decide without the decide grant, before the gate", async () => {
      const { service, permissions, modules } = setup({
        changeRequests: [makeProfileChangeRequestRow()],
      })
      permissions.deny("decide:hr-self")
      modules.setState("hr_self_service", "off")
      expectCode(
        await service.decideProfileChangeRequest(
          APPROVER,
          ORG,
          "profile-change-request-1",
          { decision: "APPROVED" }
        ),
        RoleErrorCode.ROLE_PERMISSION_DENIED
      )
    })
  })

  describe("sensitive proposals (D-SEC-5/G2, #464)", () => {
    const sensitiveRow = () =>
      makeProfileChangeRequestRow({
        field: "nationalId",
        proposedValue: "29901011234567",
      })

    it("shows the requester their own proposal, with no sensitive-read entry", async () => {
      const { service, permissions, activityLog } = setup({
        changeRequests: [sensitiveRow()],
      })
      permissions.deny("read_sensitive:employee")
      const read = unwrap(
        await service.getMyProfileChangeRequest(
          ACTOR,
          ORG,
          "profile-change-request-1"
        )
      )
      expect(read.proposedValue).toBe("29901011234567")
      const page = unwrap(
        await service.listMyProfileChangeRequests(ACTOR, ORG, {
          page: 1,
          pageSize: 20,
        })
      )
      expect(page.items[0]?.proposedValue).toBe("29901011234567")
      const created = unwrap(
        await service.createProfileChangeRequest(ACTOR, ORG, {
          field: "birthDate",
          proposedValue: "1999-01-01",
        })
      )
      expect(created.proposedValue).toBe("1999-01-01")
      expect(
        activityLog.entries.filter(
          (e) => e.action === "employee.sensitive_read"
        )
      ).toEqual([])
    })

    it("masks a sensitive proposal for a non-requester without read_sensitive:employee", async () => {
      const { service, permissions, activityLog } = setup({
        changeRequests: [sensitiveRow()],
      })
      permissions.deny("read_sensitive:employee")
      const read = unwrap(
        await service.getMyProfileChangeRequest(
          APPROVER,
          ORG,
          "profile-change-request-1"
        )
      )
      expect(read.proposedValue).toBeNull()
      const decided = unwrap(
        await service.decideProfileChangeRequest(
          APPROVER,
          ORG,
          "profile-change-request-1",
          { decision: "REJECTED" }
        )
      )
      expect(decided.request.proposedValue).toBeNull()
      expect(
        activityLog.entries.filter(
          (e) => e.action === "employee.sensitive_read"
        )
      ).toEqual([])
      expect(JSON.stringify(activityLog.entries)).not.toContain(
        "29901011234567"
      )
    })

    it("audits a non-requester unmasked view as employee.sensitive_read", async () => {
      const { service, activityLog } = setup({
        changeRequests: [sensitiveRow()],
      })
      // The fake grants read_sensitive:employee unless denied.
      const read = unwrap(
        await service.getMyProfileChangeRequest(
          APPROVER,
          ORG,
          "profile-change-request-1"
        )
      )
      expect(read.proposedValue).toBe("29901011234567")
      const decided = unwrap(
        await service.decideProfileChangeRequest(
          APPROVER,
          ORG,
          "profile-change-request-1",
          { decision: "APPROVED" }
        )
      )
      expect(decided.request.proposedValue).toBe("29901011234567")
      const sensitive = activityLog.entries.filter(
        (e) => e.action === "employee.sensitive_read"
      )
      expect(sensitive).toHaveLength(2)
      for (const entry of sensitive) {
        expect(entry).toMatchObject({
          orgId: ORG,
          actorId: APPROVER,
          resourceId: "employee-1",
          metadata: {
            grant: "read_sensitive:employee",
            surface: "detail",
          },
        })
      }
      expect(JSON.stringify(activityLog.entries)).not.toContain(
        "29901011234567"
      )
      expect(
        activityLog.calls
          .filter((c) => c.entry.action === "employee.sensitive_read")
          .every((c) => c.opts?.required === true)
      ).toBe(true)
      // State entry first, sensitive entry second, on decide.
      const actions = activityLog.entries.map((e) => e.action)
      expect(actions.indexOf("hr_self.change_decided")).toBeLessThan(
        actions.lastIndexOf("employee.sensitive_read")
      )
    })

    it("masks the proposal when the sensitive-read entry fails, decision stands", async () => {
      const { service, activityLog } = setup({
        changeRequests: [sensitiveRow()],
      })
      activityLog.failNext = true
      const decided = unwrap(
        await service.decideProfileChangeRequest(
          APPROVER,
          ORG,
          "profile-change-request-1",
          { decision: "APPROVED" }
        )
      )
      expect(decided.request.status).toBe("APPROVED")
      expect(decided.request.proposedValue).toBeNull()
      expect(
        activityLog.entries.some(
          (e) => e.action === "hr_self.change_decided"
        )
      ).toBe(true)
      expect(
        activityLog.entries.some(
          (e) => e.action === "employee.sensitive_read"
        )
      ).toBe(false)
    })

    it("never masks a non-sensitive proposal for a non-requester", async () => {
      const { service, permissions, activityLog } = setup({
        changeRequests: [makeProfileChangeRequestRow()],
      })
      permissions.deny("read_sensitive:employee")
      const read = unwrap(
        await service.getMyProfileChangeRequest(
          APPROVER,
          ORG,
          "profile-change-request-1"
        )
      )
      expect(read.proposedValue).toBe("Ada")
      expect(activityLog.entries).toEqual([])
    })
  })

  describe("canDisable", () => {
    it("allows disabling with no unresolved requests", async () => {
      const { service } = setup()
      const result = await service.canDisable(ORG)
      expect(result).toEqual({ allowed: true, blockers: [] })
    })

    it("blocks on pending and draft requests, as data", async () => {
      const { service } = setup({
        changeRequests: [
          makeProfileChangeRequestRow(),
          makeProfileChangeRequestRow({
            id: "profile-change-request-2",
            status: "DRAFT",
          }),
          makeProfileChangeRequestRow({
            id: "profile-change-request-3",
            status: "APPROVED",
            decidedBy: APPROVER,
          }),
        ],
      })
      const result = await service.canDisable(ORG)
      expect(result.allowed).toBe(false)
      expect(result.blockers).toHaveLength(2)
      expect(result.blockers.map((b) => b.code)).toEqual([
        "HR_SELF_HAS_DRAFT_CHANGE_REQUESTS",
        "HR_SELF_HAS_PENDING_CHANGE_REQUESTS",
      ])
      expect(result.blockers[1]?.howMany).toBe(1)
    })
  })
})
