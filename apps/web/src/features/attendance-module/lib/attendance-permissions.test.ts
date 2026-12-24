import { describe, expect, it } from "vitest"
import type { PermissionSnapshot } from "@avuny/contracts"

import {
  deriveAttendanceAbilities,
  deriveAttendanceCorrectionAbilities,
  deriveAttendanceRecordAbilities,
  deriveShiftAssignmentAbilities,
} from "./attendance-permissions"

const none: PermissionSnapshot = { isOwner: false, statements: [] }
const owner: PermissionSnapshot = { isOwner: true, statements: [] }

describe("attendance permissions", () => {
  it("grants everything to the owner", () => {
    const abilities = deriveAttendanceAbilities(owner)
    expect(abilities.attendance.canList).toBe(true)
    expect(abilities.attendance.canApproveCorrection).toBe(true)
    expect(abilities.attendance.canReadAll).toBe(true)
    expect(abilities.shift.canDelete).toBe(true)
    expect(abilities.holiday.canCreate).toBe(true)
    expect(abilities.overtimeRule.canUpdate).toBe(true)
  })

  it("grants nothing to a member with no statements", () => {
    const abilities = deriveAttendanceAbilities(none)
    expect(abilities.attendance.canList).toBe(false)
    expect(abilities.attendance.canApproveCorrection).toBe(false)
    expect(abilities.correction.canCreate).toBe(false)
    expect(abilities.shift.canCreate).toBe(false)
  })

  it("records are never deletable, even for the owner", () => {
    expect(deriveAttendanceRecordAbilities(owner).canDelete).toBe(false)
  })

  it("derives record abilities from the hr-attendance keys", () => {
    const abilities = deriveAttendanceRecordAbilities({
      isOwner: false,
      statements: [
        {
          effect: "allow",
          resource: "hr_attendance",
          action: "list",
          resourceId: "*",
        },
        {
          effect: "allow",
          resource: "hr_attendance",
          action: "read_all",
          resourceId: "*",
        },
      ],
    })
    expect(abilities.canList).toBe(true)
    expect(abilities.canReadAll).toBe(true)
    expect(abilities.canCreate).toBe(false)
    expect(abilities.canApproveCorrection).toBe(false)
  })

  it("derives correction abilities from the correction resource", () => {
    const abilities = deriveAttendanceCorrectionAbilities({
      isOwner: false,
      statements: [
        {
          effect: "allow",
          resource: "hr_attendance_correction",
          action: "list",
          resourceId: "*",
        },
        {
          effect: "allow",
          resource: "hr_attendance_correction",
          action: "create",
          resourceId: "*",
        },
        {
          effect: "allow",
          resource: "hr_attendance",
          action: "approve_correction",
          resourceId: "*",
        },
      ],
    })
    expect(abilities.canList).toBe(true)
    expect(abilities.canCreate).toBe(true)
    expect(abilities.canRead).toBe(false)
    expect(abilities.canApproveCorrection).toBe(true)
  })

  it("derives assignment abilities from the shift keys", () => {
    const abilities = deriveShiftAssignmentAbilities({
      isOwner: false,
      statements: [
        {
          effect: "allow",
          resource: "hr_shift",
          action: "create",
          resourceId: "*",
        },
      ],
    })
    expect(abilities.canCreate).toBe(true)
    expect(abilities.canDelete).toBe(false)
  })

  it("lets a deny beat an allow", () => {
    const abilities = deriveAttendanceRecordAbilities({
      isOwner: false,
      statements: [
        {
          effect: "allow",
          resource: "hr_attendance",
          action: "list",
          resourceId: "*",
        },
        {
          effect: "deny",
          resource: "hr_attendance",
          action: "list",
          resourceId: "*",
        },
      ],
    })
    expect(abilities.canList).toBe(false)
  })
})
