export { leadRoutes, createLeadRoutes } from "./hono-routes/index.js"
export { LeadErrorCode, leadErrorsHttpMap } from "./lead.errors.js"
export { leadErrorMap } from "./lead.error-map.js"
export { LEAD_PERMISSIONS } from "./lead.permissions.js"
export { createLeadService } from "./lead.service.js"
export { createLeadRepository } from "./lead.repository.js"
export { leadRules } from "./lead.rules.js"
export {
  leadService,
  getLeadService,
  leadRepository,
  getLeadRepository,
} from "./deps.js"
export {
  createFakeLeadRepository,
  makeLeadRow,
  FakeActivityLog,
  FakePermissionChecker,
  FakeModuleGate,
  FakePartyPort,
  FakeOpportunityLink,
} from "./testing.js"
export type {
  LeadService,
  LeadServiceDeps,
  LeadRepository,
  PermissionChecker,
  ModuleGate,
  PartyPort,
  ActivityLog,
  ActivityLogEntry,
} from "./lead.types.js"
