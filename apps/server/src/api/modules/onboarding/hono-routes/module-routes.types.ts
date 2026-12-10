import type { MiddlewareHandler } from "hono"
import type {
  ChecklistInstanceService,
  ChecklistTemplateService,
  FinalSettlementService,
} from "../onboarding.types.js"

export interface RouteDeps {
  templates: ChecklistTemplateService
  instances: ChecklistInstanceService
  settlements: FinalSettlementService
  requireAuth: MiddlewareHandler
}
