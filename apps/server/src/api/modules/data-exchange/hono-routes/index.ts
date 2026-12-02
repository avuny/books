import { createOpenAPIRouter } from "@avuny/hono"
import { requireAuth } from "../../auth/index.js"
import { dataExchangeService } from "../deps.js"
import { appendImportRowsRoute } from "./append-import-rows.route.js"
import { createImportJobRoute } from "./create-import-job.route.js"
import { saveImportMappingRoute } from "./save-import-mapping.route.js"
import { getImportPreviewRoute } from "./get-import-preview.route.js"
import { createExportRoute } from "./create-export.route.js"
import { advanceExportRoute } from "./advance-export.route.js"
import { cancelExportRoute } from "./cancel-export.route.js"
import { getExportRoute } from "./get-export.route.js"
import { listExportsRoute } from "./list-exports.route.js"
import { downloadExportRoute } from "./download-export.route.js"
import { exportSyncRoute } from "./export-sync.route.js"
import { getImportRejectedRoute } from "./get-import-rejected.route.js"
import { startImportRoute } from "./start-import.route.js"
import { advanceImportRoute } from "./advance-import.route.js"
import { cancelImportRoute } from "./cancel-import.route.js"
import { validateImportRoute } from "./validate-import.route.js"
import { suggestImportMappingRoute } from "./suggest-import-mapping.route.js"
import { getImportAnalysisRoute } from "./get-import-analysis.route.js"
import { getStockOnHandRoute } from "./get-stock-on-hand.route.js"
import { getStockReconciliationRoute } from "./get-stock-reconciliation.route.js"
import { getTrialBalanceReportRoute } from "./get-trial-balance-report.route.js"
import { getImportReconciliationRoute, verifyImportReconciliationRoute } from "./import-reconciliation.route.js"
import { getImportJobRoute } from "./get-import-job.route.js"
import { listDataExchangeEntitiesRoute } from "./list-data-exchange-entities.route.js"
import { listImportJobsRoute } from "./list-import-jobs.route.js"
import { listMappingTemplatesRoute } from "./list-mapping-templates.route.js"
import { createMappingTemplateRoute } from "./create-mapping-template.route.js"
import { matchMappingTemplatesRoute } from "./match-mapping-templates.route.js"
import { updateMappingTemplateRoute } from "./update-mapping-template.route.js"
import { archiveMappingTemplateRoute } from "./archive-mapping-template.route.js"
import { getOpeningBalancesPreviewRoute } from "./get-opening-balances-preview.route.js"
import { postOpeningBalancesImportRoute } from "./post-opening-balances-import.route.js"
import { openPackageRoute } from "./open-package.route.js"
import { exportPackageRoute } from "./export-package.route.js"
import { getDiagnosticsRoute } from "./get-diagnostics.route.js"
import type { RouteDeps } from "./module-routes.types.js"

export const createDataExchangeRoutes = (deps: RouteDeps) => {
  const router = createOpenAPIRouter()
  router.route("/", listDataExchangeEntitiesRoute(deps))
  router.route("/", listImportJobsRoute(deps))
  router.route("/", getImportJobRoute(deps))
  router.route("/", createImportJobRoute(deps))
  router.route("/", appendImportRowsRoute(deps))
  router.route("/", getImportAnalysisRoute(deps))
  router.route("/", getStockOnHandRoute(deps))
  router.route("/", getStockReconciliationRoute(deps))
  router.route("/", getTrialBalanceReportRoute(deps))
  router.route("/", getImportReconciliationRoute(deps))
  router.route("/", verifyImportReconciliationRoute(deps))
  router.route("/", saveImportMappingRoute(deps))
  router.route("/", suggestImportMappingRoute(deps))
  router.route("/", validateImportRoute(deps))
  router.route("/", getImportPreviewRoute(deps))
  router.route("/", getImportRejectedRoute(deps))
  router.route("/", exportSyncRoute(deps))
  router.route("/", downloadExportRoute(deps))
  router.route("/", listExportsRoute(deps))
  router.route("/", getExportRoute(deps))
  router.route("/", cancelExportRoute(deps))
  router.route("/", advanceExportRoute(deps))
  router.route("/", createExportRoute(deps))
  router.route("/", getOpeningBalancesPreviewRoute(deps))
  router.route("/", postOpeningBalancesImportRoute(deps))
  router.route("/", startImportRoute(deps))
  router.route("/", advanceImportRoute(deps))
  router.route("/", cancelImportRoute(deps))
  router.route("/", listMappingTemplatesRoute(deps))
  router.route("/", createMappingTemplateRoute(deps))
  router.route("/", matchMappingTemplatesRoute(deps))
  router.route("/", updateMappingTemplateRoute(deps))
  router.route("/", archiveMappingTemplateRoute(deps))
  router.route("/", openPackageRoute(deps))
  router.route("/", exportPackageRoute(deps))
  router.route("/", getDiagnosticsRoute(deps))
  return router
}

export const dataExchangeRoutes = createDataExchangeRoutes({ service: dataExchangeService, requireAuth })

export default dataExchangeRoutes
