import { describe, expect, it } from "vitest"

import {
  normalizeLeaveRequest,
  normalizeLeaveType,
} from "./leave-api"
import type { LeaveRequestDto } from "./types"

// Complete contracts DTOs: the normalizers are pass-throughs of what
// the server sends (the API always returns every field), so the tests
// assert shape preservation, not default-filling.
const rawRequest: LeaveRequestDto = {
  id: "request-1",
  orgId: "org-1",
  employeeId: "employee-1",
  leaveTypeId: "type-1",
  startDate: "2026-12-07",
  endDate: "2026-12-08",
  startHalfDay: false,
  endHalfDay: false,
  daysHalfUnits: 4,
  status: "PENDING",
  requestedBy: "employee-1",
  approvers: [
    {
      employeeId: "employee-2",
      userId: "user-2",
      status: "PENDING",
      decidedAt: null,
      note: null,
    },
  ],
  currentApproverId: "employee-2",
  reason: null,
  decidedBy: null,
  decidedAt: null,
  decisionNote: null,
  createdAt: "2026-12-03T00:00:00.000Z",
  updatedAt: "2026-12-03T00:00:00.000Z",
  deletedAt: null,
}

describe("leave-api normalization", () => {
  it("passes a request DTO through unchanged", () => {
    expect(normalizeLeaveRequest(rawRequest)).toEqual(rawRequest)
  })

  it("keeps present values untouched, including half-day flags", () => {
    const request = normalizeLeaveRequest({
      ...rawRequest,
      startHalfDay: true,
      reason: "Family trip",
      decidedBy: "employee-2",
      decidedAt: "2026-12-03T01:00:00.000Z",
    })
    expect(request.startHalfDay).toBe(true)
    expect(request.reason).toBe("Family trip")
    expect(request.decidedBy).toBe("employee-2")
    expect(request.decidedAt).toBe("2026-12-03T01:00:00.000Z")
    // Days stay integer half-day units: 4 units = 2 whole days.
    expect(request.daysHalfUnits).toBe(4)
    // The server sends no denormalized names.
    expect("employeeName" in request).toBe(false)
    expect("leaveTypeName" in request).toBe(false)
  })

  it("normalizes a leave type with a null max-consecutive-days", () => {
    expect(
      normalizeLeaveType({
        id: "type-1",
        orgId: "org-1",
        code: "ANNUAL",
        nameEn: "Annual leave",
        nameAr: "إجازة سنوية",
        paid: true,
        requiresAttachment: false,
        maxConsecutiveDays: null,
        accrualRuleRef: null,
        carryOverMode: "NONE",
        carryOverMaxHalfUnits: null,
        restriction: null,
        status: "ACTIVE",
        createdAt: "2026-12-03T00:00:00.000Z",
        updatedAt: "2026-12-03T00:00:00.000Z",
        deletedAt: null,
      }),
    ).toEqual({
      id: "type-1",
      orgId: "org-1",
      code: "ANNUAL",
      nameEn: "Annual leave",
      nameAr: "إجازة سنوية",
      paid: true,
      requiresAttachment: false,
      maxConsecutiveDays: null,
      accrualRuleRef: null,
      carryOverMode: "NONE",
      carryOverMaxHalfUnits: null,
      restriction: null,
      status: "ACTIVE",
      createdAt: "2026-12-03T00:00:00.000Z",
      updatedAt: "2026-12-03T00:00:00.000Z",
      deletedAt: null,
    })
  })
})
