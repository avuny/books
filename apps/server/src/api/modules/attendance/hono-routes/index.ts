import { createOpenAPIRouter } from "@avuny/hono"
import { requireAuth } from "../../auth/index.js"
import { attendanceService } from "../deps.js"
import type { RouteDeps } from "./module-routes.types.js"
import { createShiftRoute } from "./create-shift.route.js"
import { listShiftsRoute } from "./list-shifts.route.js"
import { shiftOptionsRoute } from "./shift-options.route.js"
import { getShiftRoute } from "./get-shift.route.js"
import { updateShiftRoute } from "./update-shift.route.js"
import { deleteShiftRoute } from "./delete-shift.route.js"
import { createShiftAssignmentRoute } from "./create-shift-assignment.route.js"
import { listShiftAssignmentsRoute } from "./list-shift-assignments.route.js"
import { getShiftAssignmentRoute } from "./get-shift-assignment.route.js"
import { updateShiftAssignmentRoute } from "./update-shift-assignment.route.js"
import { deleteShiftAssignmentRoute } from "./delete-shift-assignment.route.js"
import { clockInRoute } from "./clock-in.route.js"
import { clockOutRoute } from "./clock-out.route.js"
import { listAttendanceRecordsRoute } from "./list-attendance-records.route.js"
import { createAttendanceCorrectionRoute } from "./create-attendance-correction.route.js"
import { listAttendanceCorrectionsRoute } from "./list-attendance-corrections.route.js"
import { getAttendanceCorrectionRoute } from "./get-attendance-correction.route.js"
import { decideAttendanceCorrectionRoute } from "./decide-attendance-correction.route.js"
import { getAttendanceRecordRoute } from "./get-attendance-record.route.js"
import { createHolidayCalendarRoute } from "./create-holiday-calendar.route.js"
import { listHolidayCalendarsRoute } from "./list-holiday-calendars.route.js"
import { holidayCalendarOptionsRoute } from "./holiday-calendar-options.route.js"
import { getHolidayCalendarRoute } from "./get-holiday-calendar.route.js"
import { updateHolidayCalendarRoute } from "./update-holiday-calendar.route.js"
import { deleteHolidayCalendarRoute } from "./delete-holiday-calendar.route.js"
import { createHolidayRoute } from "./create-holiday.route.js"
import { listHolidaysRoute } from "./list-holidays.route.js"
import { getHolidayRoute } from "./get-holiday.route.js"
import { updateHolidayRoute } from "./update-holiday.route.js"
import { deleteHolidayRoute } from "./delete-holiday.route.js"
import { createOvertimeRuleRoute } from "./create-overtime-rule.route.js"
import { listOvertimeRulesRoute } from "./list-overtime-rules.route.js"
import { getOvertimeRuleRoute } from "./get-overtime-rule.route.js"
import { updateOvertimeRuleRoute } from "./update-overtime-rule.route.js"
import { deleteOvertimeRuleRoute } from "./delete-overtime-rule.route.js"

export const createAttendanceRoutes = (deps: RouteDeps) => {
  const router = createOpenAPIRouter()

  // The static /options paths are registered before the parameterized
  // /{id} paths so they can never be shadowed by them. The
  // /attendance/corrections routes are likewise registered before the
  // /attendance/{recordId} route.
  router.route("/", createShiftRoute(deps))
  router.route("/", listShiftsRoute(deps))
  router.route("/", shiftOptionsRoute(deps))
  router.route("/", getShiftRoute(deps))
  router.route("/", updateShiftRoute(deps))
  router.route("/", deleteShiftRoute(deps))
  router.route("/", createShiftAssignmentRoute(deps))
  router.route("/", listShiftAssignmentsRoute(deps))
  router.route("/", getShiftAssignmentRoute(deps))
  router.route("/", updateShiftAssignmentRoute(deps))
  router.route("/", deleteShiftAssignmentRoute(deps))
  router.route("/", clockInRoute(deps))
  router.route("/", clockOutRoute(deps))
  router.route("/", listAttendanceRecordsRoute(deps))
  router.route("/", createAttendanceCorrectionRoute(deps))
  router.route("/", listAttendanceCorrectionsRoute(deps))
  router.route("/", getAttendanceCorrectionRoute(deps))
  router.route("/", decideAttendanceCorrectionRoute(deps))
  router.route("/", getAttendanceRecordRoute(deps))
  router.route("/", createHolidayCalendarRoute(deps))
  router.route("/", listHolidayCalendarsRoute(deps))
  router.route("/", holidayCalendarOptionsRoute(deps))
  router.route("/", getHolidayCalendarRoute(deps))
  router.route("/", updateHolidayCalendarRoute(deps))
  router.route("/", deleteHolidayCalendarRoute(deps))
  router.route("/", createHolidayRoute(deps))
  router.route("/", listHolidaysRoute(deps))
  router.route("/", getHolidayRoute(deps))
  router.route("/", updateHolidayRoute(deps))
  router.route("/", deleteHolidayRoute(deps))
  router.route("/", createOvertimeRuleRoute(deps))
  router.route("/", listOvertimeRulesRoute(deps))
  router.route("/", getOvertimeRuleRoute(deps))
  router.route("/", updateOvertimeRuleRoute(deps))
  router.route("/", deleteOvertimeRuleRoute(deps))

  return router
}

export const attendanceRoutes = createAttendanceRoutes({
  service: attendanceService,
  requireAuth,
})

export default attendanceRoutes
