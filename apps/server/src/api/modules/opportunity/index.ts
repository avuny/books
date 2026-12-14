export { opportunityRoutes, createOpportunityRoutes } from "./hono-routes/index.js"
export {
  OpportunityErrorCode,
  opportunityErrorsHttpMap,
} from "./opportunity.errors.js"
export { opportunityErrorMap } from "./opportunity.error-map.js"
export { OPPORTUNITY_PERMISSIONS } from "./opportunity.permissions.js"
export { createOpportunityService } from "./opportunity.service.js"
export { createOpportunityRepository } from "./opportunity.repository.js"
export { opportunityRules } from "./opportunity.rules.js"
export {
  opportunityService,
  getOpportunityService,
  opportunityRepository,
  getOpportunityRepository,
} from "./deps.js"
export {
  createFakeOpportunityRepository,
  makeOpportunityRow,
  FakeActivityLog,
  FakePermissionChecker,
  FakeModuleGate,
  FakeLeadPort,
  FakePartyPort,
} from "./testing.js"
export type {
  OpportunityService,
  OpportunityServiceDeps,
  OpportunityRepository,
  OpportunityLinkPort,
  PermissionChecker,
  ModuleGate,
  LeadPort,
  PartyPort,
  ActivityLog,
  ActivityLogEntry,
} from "./opportunity.types.js"
