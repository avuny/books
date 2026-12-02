import { EmployeeErrorCode } from "@avuny/contracts/employee"
import type { ErrorMeta } from "@avuny/utils"

export { EmployeeErrorCode }

/**
 * HTTP metadata for every Employee domain error. Statuses follow the lead
 * precedent (lead.errors.ts): not-found 404, invalid transitions 409,
 * missing required reason 422, inactive/missing linked party 422/404,
 * module disabled 403.
 */
export const employeeErrorsHttpMap = {
  HR_EMPLOYEE_NOT_FOUND: {
    statusCode: 404,
    responseMessage: "Employee not found",
  },
  HR_EMPLOYEE_INVALID_TRANSITION: {
    statusCode: 409,
    responseMessage: "This status change is not allowed for the employee",
  },
  HR_EMPLOYEE_ALREADY_TERMINATED: {
    statusCode: 409,
    responseMessage: "This employee has already been terminated",
  },
  HR_EMPLOYEE_TERMINATE_REASON_REQUIRED: {
    statusCode: 422,
    responseMessage: "A reason is required to terminate an employee",
  },
  HR_EMPLOYEE_MANAGER_CYCLE: {
    statusCode: 409,
    responseMessage: "The manager assignment would create a reporting cycle",
  },
  HR_EMPLOYEE_MANAGER_NOT_FOUND: {
    statusCode: 404,
    responseMessage: "The manager could not be found in this organization",
  },
  HR_EMPLOYEE_DELETE_NOT_ALLOWED: {
    statusCode: 409,
    responseMessage:
      "Only a draft employee with no job history can be deleted",
  },
  HR_EMPLOYEE_PARTY_ROLE_NOT_ACTIVE: {
    statusCode: 422,
    responseMessage: "The linked vendor is no longer active",
  },
  HR_EMPLOYEE_PARTY_NOT_FOUND: {
    statusCode: 404,
    responseMessage: "The linked vendor could not be found",
  },
  HR_EMPLOYEE_USER_ALREADY_LINKED: {
    statusCode: 409,
    responseMessage:
      "This organization member is already linked to another employee",
  },
  HR_EMPLOYEE_MODULE_DISABLED: {
    statusCode: 403,
    responseMessage: "HR is disabled for this organization",
  },
} as const satisfies Record<EmployeeErrorCode, ErrorMeta>
