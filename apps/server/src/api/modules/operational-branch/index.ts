export { operationalBranchRoutes, createOperationalBranchRoutes } from "./hono-routes/index.js"
export { operationalBranchService, getOperationalBranchService } from "./deps.js"
export { createOperationalBranchService } from "./operational-branch.service.js"
export { operationalBranchErrorsHttpMap } from "./operational-branch.errors.js"
export { OPERATIONAL_BRANCH_PERMISSIONS } from "./operational-branch.permissions.js"
export { seedOperationalBranchDefaults, MAIN_BRANCH } from "./operational-branch.defaults.js"
// B2 (warehouses) and B7 (registers, shifts, documents) register their checks and usage providers
// here, so the deactivation and code-lock rules start answering without a change in the service.
export {
  createOperationalBranchBlockerRegistry,
  operationalBranchBlockerRegistry,
  type OperationalBranchBlockerCheck,
  type OperationalBranchBlockerRegistry,
} from "./operational-branch.blockers.js"
export {
  createOperationalBranchUsageRegistry,
  operationalBranchUsageRegistry,
  type OperationalBranchUsageProvider,
  type OperationalBranchUsageRegistry,
} from "./operational-branch.usage.js"
export type { OperationalBranchService, OperationalBranchRepository, ActivityLog, AuditEntry } from "./operational-branch.types.js"
