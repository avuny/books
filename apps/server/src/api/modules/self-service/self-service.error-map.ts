import { roleErrorsHttpMap } from "../role/index.js"
import { leaveErrorsHttpMap } from "../leave/leave.errors.js"
import { attendanceErrorsHttpMap } from "../attendance/attendance.errors.js"
import { expensesErrorsHttpMap } from "../expenses/expenses.errors.js"
import { employeeErrorsHttpMap } from "../employee/employee.errors.js"
import { selfServiceErrorsHttpMap } from "./self-service.errors.js"

/**
 * Combined map for routes: every self-service domain error, plus the
 * owning modules' errors surfaced unchanged when a delegated /me call
 * fails (a leave overlap, an already-checked-in clock-in, an expense
 * balance for a missing employee, an employee read the actor may not
 * see), and the shared denial. Spreading the owning maps wholesale is
 * the expenses precedent ("even the ones the service never raises"):
 * a route lists only the codes its endpoint can return, and the map
 * never fails on a code the delegation can produce.
 */
export const selfServiceErrorMap = {
  ...selfServiceErrorsHttpMap,
  ...leaveErrorsHttpMap,
  ...attendanceErrorsHttpMap,
  ...expensesErrorsHttpMap,
  ...employeeErrorsHttpMap,
  ROLE_PERMISSION_DENIED: roleErrorsHttpMap.ROLE_PERMISSION_DENIED,
} as const
