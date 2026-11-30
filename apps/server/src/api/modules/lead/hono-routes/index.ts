import { createOpenAPIRouter } from "@avuny/hono"
import { requireAuth } from "../../auth/index.js"
import { leadService } from "../deps.js"
import type { RouteDeps } from "./module-routes.types.js"
import { createLeadRoute } from "./create-lead.route.js"
import { listLeadsRoute } from "./list-leads.route.js"
import { leadOptionsRoute } from "./lead-options.route.js"
import { getLeadRoute } from "./get-lead.route.js"
import { updateLeadRoute } from "./update-lead.route.js"
import { deleteLeadRoute } from "./delete-lead.route.js"
import { qualifyLeadRoute } from "./qualify-lead.route.js"
import { disqualifyLeadRoute } from "./disqualify-lead.route.js"
import { convertLeadRoute } from "./convert-lead.route.js"
import { reopenLeadRoute } from "./reopen-lead.route.js"
import { leadConversionReportRoute } from "./lead-conversion-report.route.js"

export const createLeadRoutes = (deps: RouteDeps) => {
  const router = createOpenAPIRouter()

  // The static /options and /reports/* paths are registered before the
  // parameterized /{leadId} paths so they can never be shadowed by them.
  router.route("/", listLeadsRoute(deps))
  router.route("/", leadOptionsRoute(deps))
  router.route("/", leadConversionReportRoute(deps))
  router.route("/", createLeadRoute(deps))
  router.route("/", getLeadRoute(deps))
  router.route("/", updateLeadRoute(deps))
  router.route("/", deleteLeadRoute(deps))
  router.route("/", qualifyLeadRoute(deps))
  router.route("/", disqualifyLeadRoute(deps))
  router.route("/", convertLeadRoute(deps))
  router.route("/", reopenLeadRoute(deps))

  return router
}

export const leadRoutes = createLeadRoutes({
  service: leadService,
  requireAuth,
})

export default leadRoutes
