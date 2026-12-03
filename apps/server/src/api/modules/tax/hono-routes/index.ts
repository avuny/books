import { createOpenAPIRouter } from "@avuny/hono"
import { requireAuth } from "../../auth/index.js"
import { taxService } from "../deps.js"
import { taxCodeRoutes } from "./tax-codes.route.js"
import { taxRateRoutes } from "./tax-rates.route.js"
import { taxGroupRoutes } from "./tax-groups.route.js"
import { taxClassRoutes } from "./tax-classes.route.js"
import { taxRuleRoutes } from "./tax-rules.route.js"
import { taxPartyProfileRoutes } from "./tax-party-profiles.route.js"
import { taxPolicyRoutes } from "./tax-policy.route.js"
import { taxReportRoutes } from "./tax-reports.route.js"
import { taxCalculateRoutes } from "./tax-calculate.route.js"
import type { RouteDeps } from "./module-routes.types.js"

export const createTaxRoutes = (deps: RouteDeps) => {
  const router = createOpenAPIRouter()
  router.route("/", taxCodeRoutes(deps))
  router.route("/", taxRateRoutes(deps))
  router.route("/", taxGroupRoutes(deps))
  router.route("/", taxClassRoutes(deps))
  router.route("/", taxRuleRoutes(deps))
  router.route("/", taxPartyProfileRoutes(deps))
  router.route("/", taxPolicyRoutes(deps))
  router.route("/", taxCalculateRoutes(deps))
  router.route("/", taxReportRoutes(deps))
  return router
}

export const taxRoutes = createTaxRoutes({ service: taxService, requireAuth })

export default taxRoutes
