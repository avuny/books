export { orgStructureRoutes, createOrgStructureRoutes } from "./hono-routes/index.js"
export {
  OrgStructureErrorCode,
  orgStructureErrorsHttpMap,
} from "./org-structure.errors.js"
export { orgStructureErrorMap } from "./org-structure.error-map.js"
export { ORG_STRUCTURE_PERMISSIONS } from "./org-structure.permissions.js"
export { createOrgStructureService } from "./org-structure.service.js"
export { createOrgStructureRepository } from "./org-structure.repository.js"
export { orgStructureRules } from "./org-structure.rules.js"
export {
  orgStructureService,
  getOrgStructureService,
  orgStructureRepository,
  getOrgStructureRepository,
} from "./deps.js"
export {
  createFakeOrgStructureRepository,
  makeDepartmentRow,
  makePositionRow,
  makeBranchRow,
  makeGradeRow,
  makeOrgEmployeeRow,
  FakeActivityLog,
  FakePermissionChecker,
  FakeModuleGate,
  FakeScopeResolver,
} from "./testing.js"
export type {
  OrgStructureService,
  OrgStructureServiceDeps,
  OrgStructureRepository,
  PermissionChecker,
  ModuleGate,
  ScopeResolver,
  OrgStructureScope,
  CanDisableBlocker,
  CanDisableResult,
  ActivityLog,
  ActivityLogEntry,
} from "./org-structure.types.js"
