import { createOpenAPIRouter } from "@avuny/hono"
import { requireAuth } from "../../auth/index.js"
import { dataExchangeService } from "../deps.js"
import { appendImportRowsRoute } from "./append-import-rows.route.js"
import { createImportJobRoute } from "./create-import-job.route.js"
import { getImportAnalysisRoute } from "./get-import-analysis.route.js"
import { getImportJobRoute } from "./get-import-job.route.js"
import { listDataExchangeEntitiesRoute } from "./list-data-exchange-entities.route.js"
import { listImportJobsRoute } from "./list-import-jobs.route.js"
import type { RouteDeps } from "./module-routes.types.js"

export const createDataExchangeRoutes = (deps: RouteDeps) => {
  const router = createOpenAPIRouter()
  router.route("/", listDataExchangeEntitiesRoute(deps))
  router.route("/", listImportJobsRoute(deps))
  router.route("/", getImportJobRoute(deps))
  router.route("/", createImportJobRoute(deps))
  router.route("/", appendImportRowsRoute(deps))
  router.route("/", getImportAnalysisRoute(deps))
  return router
}

export const dataExchangeRoutes = createDataExchangeRoutes({ service: dataExchangeService, requireAuth })

export default dataExchangeRoutes
