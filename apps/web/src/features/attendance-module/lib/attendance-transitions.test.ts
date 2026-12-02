import { describe, expect, it } from "vitest"

import {
  allowedAttendanceCorrectionActions,
  allowedAttendanceRecordActions,
  allowedAttendanceResourceActions,
} from "./attendance-transitions"

describe("attendance transitions", () => {
  it("offers clock-out only while the record is open", () => {
    expect(allowedAttendanceRecordActions("OPEN")).toEqual({
      canClockOut: true,
      canRequestCorrection: false,
    })
    expect(allowedAttendanceRecordActions("CLOSED")).toEqual({
      canClockOut: false,
      canRequestCorrection: true,
    })
    expect(allowedAttendanceRecordActions("CORRECTED")).toEqual({
      canClockOut: false,
      canRequestCorrection: false,
    })
  })

  it("offers a decision only while the correction is pending", () => {
    expect(allowedAttendanceCorrectionActions("PENDING")).toEqual({
      canDecide: true,
    })
    expect(allowedAttendanceCorrectionActions("APPROVED")).toEqual({
      canDecide: false,
    })
    expect(allowedAttendanceCorrectionActions("REJECTED")).toEqual({
      canDecide: false,
    })
  })

  it("mirrors the ACTIVE ↔ INACTIVE lifecycle", () => {
    expect(allowedAttendanceResourceActions("ACTIVE")).toEqual({
      canActivate: false,
      canSuspend: true,
      canEdit: true,
      canDelete: true,
    })
    expect(allowedAttendanceResourceActions("INACTIVE")).toEqual({
      canActivate: true,
      canSuspend: false,
      canEdit: true,
      canDelete: true,
    })
  })
})
