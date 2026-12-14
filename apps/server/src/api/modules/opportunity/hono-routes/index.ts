import { createOpenAPIRouter } from "@avuny/hono"
import { requireAuth } from "../../auth/index.js"
import { opportunityService } from "../deps.js"
import type { RouteDeps } from "./module-routes.types.js"
import { createOpportunityRoute } from "./create-opportunity.route.js"
import { listOpportunitiesRoute } from "./list-opportunities.route.js"
import { opportunityOptionsRoute } from "./opportunity-options.route.js"
import { getOpportunityRoute } from "./get-opportunity.route.js"
import { updateOpportunityRoute } from "./update-opportunity.route.js"
import { advanceOpportunityRoute } from "./advance-opportunity.route.js"
import { winOpportunityRoute } from "./win-opportunity.route.js"
import { loseOpportunityRoute } from "./lose-opportunity.route.js"
import { reopenOpportunityRoute } from "./reopen-opportunity.route.js"
import { pipelineRoute } from "./pipeline.route.js"
import { pipelineReportRoute } from "./pipeline-report.route.js"

export const createOpportunityRoutes = (deps: RouteDeps) => {
  const router = createOpenAPIRouter()

  // The static /options path is registered before the parameterized
  // /{opportunityId} paths so it can never be shadowed by them.
  router.route("/", listOpportunitiesRoute(deps))
  router.route("/", opportunityOptionsRoute(deps))
  router.route("/", createOpportunityRoute(deps))
  router.route("/", getOpportunityRoute(deps))
  router.route("/", updateOpportunityRoute(deps))
  router.route("/", advanceOpportunityRoute(deps))
  router.route("/", winOpportunityRoute(deps))
  router.route("/", loseOpportunityRoute(deps))
  router.route("/", reopenOpportunityRoute(deps))
  router.route("/", pipelineRoute(deps))
  router.route("/", pipelineReportRoute(deps))

  return router
}

export const opportunityRoutes = createOpportunityRoutes({
  service: opportunityService,
  requireAuth,
})

export default opportunityRoutes
