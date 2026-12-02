import type {
  CreateEmployeeInput,
  DeleteEmployeeResponse,
  EmployeeDto,
  EmployeeListItemDto,
  EmployeeOffsetListResponse,
  EmployeeOptionDto,
  EmployeeStatus,
  TerminateEmployeeInput,
  UpdateEmployeeInput,
} from "@avuny/contracts/employee"
import { EMPLOYEE_STATUSES } from "@avuny/contracts/employee"

export type {
  CreateEmployeeInput,
  DeleteEmployeeResponse,
  EmployeeDto,
  EmployeeListItemDto,
  EmployeeOffsetListResponse,
  EmployeeOptionDto,
  EmployeeStatus,
  TerminateEmployeeInput,
  UpdateEmployeeInput,
}
export { EMPLOYEE_STATUSES }

// UI-only types live here, never in the contracts.

/** List tab scope: every employee, or one status. */
export type EmployeeScope = "all" | EmployeeStatus

/**
 * What the signed-in user may do with employees; used ONLY to show/hide UI.
 * `canList` is extra to the lead shape: `list:employee` is a separate
 * grantable action and the list page needs to know it for its denied state.
 */
export interface EmployeeAbilities {
  canList: boolean
  canCreate: boolean
  canRead: boolean
  canUpdate: boolean
  canDelete: boolean
  canTerminate: boolean
  canReadSensitive: boolean
}
