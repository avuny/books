export { employeeRoutes, createEmployeeRoutes } from "./hono-routes/index.js"
export { EmployeeErrorCode, employeeErrorsHttpMap } from "./employee.errors.js"
export { employeeErrorMap } from "./employee.error-map.js"
export { EMPLOYEE_PERMISSIONS } from "./employee.permissions.js"
export { createEmployeeService } from "./employee.service.js"
export { createEmployeeRepository } from "./employee.repository.js"
export { employeeRules } from "./employee.rules.js"
export {
  employeeService,
  getEmployeeService,
  employeeRepository,
  getEmployeeRepository,
} from "./deps.js"
export {
  createFakeEmployeeRepository,
  makeEmployeeRow,
  FakeActivityLog,
  FakePermissionChecker,
  FakeModuleGate,
  FakePartyPort,
  FakeScopeResolver,
} from "./testing.js"
export type {
  EmployeeService,
  EmployeeServiceDeps,
  EmployeeRepository,
  PermissionChecker,
  ModuleGate,
  PartyPort,
  ScopeResolver,
  EmployeeScope,
  CanDisableBlocker,
  CanDisableResult,
  ActivityLog,
  ActivityLogEntry,
} from "./employee.types.js"
