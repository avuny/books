import { roleErrorsHttpMap } from "../role/index.js"
import { attendanceErrorsHttpMap } from "./attendance.errors.js"

/** Combined map for routes: every Attendance domain error + the shared denial. */
export const attendanceErrorMap = {
  ...attendanceErrorsHttpMap,
  ROLE_PERMISSION_DENIED: roleErrorsHttpMap.ROLE_PERMISSION_DENIED,
} as const
