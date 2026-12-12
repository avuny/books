// Public API of the hr-security module. Other modules import only from here.
export {
  auditSensitiveRead,
  type SensitiveReadAuditInput,
  type SensitiveReadSurface,
} from "./sensitive-read-audit.js"
export {
  asEmployeeScopeResolver,
  asOnboardingScopeResolver,
  asUserIdsScopeResolver,
  createHrScopeResolver,
} from "./hr-scope-resolver.js"
export type {
  HrScope,
  HrScopeDeps,
  HrScopeEmployeePort,
  HrScopeResolution,
  HrScopeResolver,
} from "./hr-scope.types.js"
export { getHrScopeResolver, hrScopeResolver } from "./deps.js"
