import type {
  HrAttendanceCorrection,
  HrAttendanceRecord,
  HrHoliday,
  HrHolidayCalendar,
  HrOvertimeRule,
  HrShift,
  HrShiftAssignment,
} from "@avuny/db"
import type {
  AttendanceCorrectionDto,
  AttendanceRecordDto,
  AttendanceRecordStatus,
  AttendanceSource,
  AttendanceStatus,
  AttendanceDayType,
  HolidayCalendarDto,
  HolidayDto,
  OvertimeRuleDto,
  ShiftAssignmentDto,
  ShiftDto,
} from "@avuny/contracts/attendance"

export function toShiftDto(row: HrShift): ShiftDto {
  return {
    id: row.id,
    orgId: row.orgId,
    code: row.code,
    nameEn: row.nameEn,
    nameAr: row.nameAr,
    startTime: row.startTime,
    endTime: row.endTime,
    breakMinutes: row.breakMinutes,
    graceMinutes: row.graceMinutes,
    crossesMidnight: row.crossesMidnight,
    weeklyOffDays: [...row.weeklyOffDays],
    status: row.status as AttendanceStatus,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    deletedAt: row.deletedAt ? row.deletedAt.toISOString() : null,
  }
}

/** Shifts carry no sensitive fields, so the list item is the DTO. */
export function toShiftListItemDto(row: HrShift): ShiftDto {
  return toShiftDto(row)
}

export function toShiftAssignmentDto(
  row: HrShiftAssignment
): ShiftAssignmentDto {
  return {
    id: row.id,
    orgId: row.orgId,
    employeeId: row.employeeId,
    shiftId: row.shiftId,
    // Drizzle `date()` columns are plain YYYY-MM-DD strings, never
    // Date objects: pass them through, never call toISOString() on
    // them. (createdAt/updatedAt/deletedAt are timestamps, so they
    // stay Date -> toISOString() below.)
    effectiveFrom: row.effectiveFrom,
    effectiveTo: row.effectiveTo,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    deletedAt: row.deletedAt ? row.deletedAt.toISOString() : null,
  }
}

export function toAttendanceRecordDto(
  row: HrAttendanceRecord
): AttendanceRecordDto {
  return {
    id: row.id,
    orgId: row.orgId,
    employeeId: row.employeeId,
    workDate: row.workDate,
    checkInAt: row.checkInAt.toISOString(),
    checkOutAt: row.checkOutAt ? row.checkOutAt.toISOString() : null,
    source: row.source as AttendanceSource,
    status: row.status as AttendanceRecordStatus,
    shiftId: row.shiftId,
    lateMinutes: row.lateMinutes,
    earlyMinutes: row.earlyMinutes,
    workedMinutes: row.workedMinutes,
    overtimeMinutes: row.overtimeMinutes,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    deletedAt: row.deletedAt ? row.deletedAt.toISOString() : null,
  }
}

export function toAttendanceCorrectionDto(
  row: HrAttendanceCorrection
): AttendanceCorrectionDto {
  return {
    id: row.id,
    orgId: row.orgId,
    recordId: row.recordId,
    requestedBy: row.requestedBy,
    reason: row.reason,
    proposedCheckInAt: row.proposedCheckInAt
      ? row.proposedCheckInAt.toISOString()
      : null,
    proposedCheckOutAt: row.proposedCheckOutAt
      ? row.proposedCheckOutAt.toISOString()
      : null,
    proposedWorkDate: row.proposedWorkDate,
    status: row.status as AttendanceCorrectionDto["status"],
    decidedBy: row.decidedBy,
    decidedAt: row.decidedAt ? row.decidedAt.toISOString() : null,
    decisionNote: row.decisionNote,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    deletedAt: row.deletedAt ? row.deletedAt.toISOString() : null,
  }
}

export function toHolidayCalendarDto(row: HrHolidayCalendar): HolidayCalendarDto {
  return {
    id: row.id,
    orgId: row.orgId,
    code: row.code,
    nameEn: row.nameEn,
    nameAr: row.nameAr,
    branchId: row.branchId,
    status: row.status as AttendanceStatus,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    deletedAt: row.deletedAt ? row.deletedAt.toISOString() : null,
  }
}

/** Calendars carry no sensitive fields, so the list item is the DTO. */
export function toHolidayCalendarListItemDto(
  row: HrHolidayCalendar
): HolidayCalendarDto {
  return toHolidayCalendarDto(row)
}

export function toHolidayDto(row: HrHoliday): HolidayDto {
  return {
    id: row.id,
    orgId: row.orgId,
    calendarId: row.calendarId,
    date: row.date,
    nameEn: row.nameEn,
    nameAr: row.nameAr,
    paid: row.paid,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    deletedAt: row.deletedAt ? row.deletedAt.toISOString() : null,
  }
}

export function toOvertimeRuleDto(row: HrOvertimeRule): OvertimeRuleDto {
  return {
    id: row.id,
    orgId: row.orgId,
    dayType: row.dayType as AttendanceDayType,
    // Drizzle `numeric(10, 4)` parses to a JS string; the contracts
    // DTO is `z.number()`, so parse here — never store a float.
    multiplier: Number.parseFloat(row.multiplier),
    dailyCapMinutes: row.dailyCapMinutes,
    monthlyCapMinutes: row.monthlyCapMinutes,
    effectiveFrom: row.effectiveFrom,
    effectiveTo: row.effectiveTo,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    deletedAt: row.deletedAt ? row.deletedAt.toISOString() : null,
  }
}
