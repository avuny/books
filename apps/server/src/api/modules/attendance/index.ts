export { attendanceRoutes, createAttendanceRoutes } from "./hono-routes/index.js"
export {
  AttendanceErrorCode,
  attendanceErrorsHttpMap,
} from "./attendance.errors.js"
export { attendanceErrorMap } from "./attendance.error-map.js"
export { ATTENDANCE_PERMISSIONS } from "./attendance.permissions.js"
export { createAttendanceService } from "./attendance.service.js"
export { createAttendanceRepository } from "./attendance.repository.js"
export { attendanceRules } from "./attendance.rules.js"
export {
  resolveDayType,
  workDateInTimezone,
  weekdayOf,
  minutesSinceDateStart,
} from "./holiday-resolver.js"
export {
  attendanceService,
  getAttendanceService,
  attendanceRepository,
  getAttendanceRepository,
} from "./deps.js"
export {
  createFakeAttendanceRepository,
  makeShiftRow,
  makeShiftAssignmentRow,
  makeAttendanceRecordRow,
  makeAttendanceCorrectionRow,
  makeHolidayCalendarRow,
  makeHolidayRow,
  makeOvertimeRuleRow,
  makeEmployeeRow,
  FakeActivityLog,
  FakePermissionChecker,
  FakeModuleGate,
  FakeScopeResolver,
} from "./testing.js"
export type {
  AttendanceService,
  AttendanceServiceDeps,
  AttendanceRepository,
  PermissionChecker,
  ModuleGate,
  ScopeResolver,
  AttendanceScope,
  CanDisableBlocker,
  CanDisableResult,
  ActivityLog,
  ActivityLogEntry,
} from "./attendance.types.js"
