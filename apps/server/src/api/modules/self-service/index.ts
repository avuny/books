export { selfServiceRoutes, createSelfServiceRoutes } from "./hono-routes/index.js"
export {
  SelfServiceErrorCode,
  selfServiceErrorsHttpMap,
} from "./self-service.errors.js"
export { selfServiceErrorMap } from "./self-service.error-map.js"
export { SELF_SERVICE_PERMISSIONS } from "./self-service.permissions.js"
export { createSelfServiceService } from "./self-service.service.js"
export { createSelfServiceRepository } from "./self-service.repository.js"
export { selfServiceRules } from "./self-service.rules.js"
export {
  selfServiceService,
  getSelfServiceService,
  selfServiceRepository,
  getSelfServiceRepository,
} from "./deps.js"
export {
  createFakeSelfServiceRepository,
  makeProfileChangeRequestRow,
  makeEmployeeRow,
  FakeActivityLog,
  FakePermissionChecker,
  FakeModuleGate,
  FakeMemberLinkResolver,
  FakeLeavePort,
  FakeAttendancePort,
  FakeExpensesPort,
  FakeEmployeePort,
} from "./testing.js"
export type {
  SelfServiceService,
  SelfServiceServiceDeps,
  SelfServiceRepository,
  PermissionChecker,
  ModuleGate,
  MemberLinkResolver,
  LeavePort,
  AttendancePort,
  ExpensesPort,
  EmployeePort,
  SelfServiceCode,
  CanDisableBlocker,
  CanDisableResult,
  ActivityLog,
  ActivityLogEntry,
} from "./self-service.types.js"
