import { createOpenAPIRouter } from "@avuny/hono"
import { requireAuth } from "../../auth/index.js"
import { getReportsService } from "../deps.js"
import type { RouteDeps } from "./module-routes.types.js"
import { getHrReportCatalogRoute } from "./get-hr-report-catalog.route.js"
import { getHrHeadcountReportRoute } from "./get-hr-headcount-report.route.js"
import { getHrTurnoverReportRoute } from "./get-hr-turnover-report.route.js"
import { getHrAbsenceReportRoute } from "./get-hr-absence-report.route.js"
import { getHrLeaveLiabilityReportRoute } from "./get-hr-leave-liability-report.route.js"
import { getHrPayrollCostReportRoute } from "./get-hr-payroll-cost-report.route.js"
import { getHrCertificatesReportRoute } from "./get-hr-certificates-report.route.js"
import { captureHrReportSnapshotRoute } from "./capture-hr-report-snapshot.route.js"
import { listHrReportSnapshotsRoute } from "./list-hr-report-snapshots.route.js"
import { exportHrReportRoute } from "./export-hr-report.route.js"

/**
 * HR reports routes (HR 14, #476): 10 endpoints under
 * `/organizations/{orgId}/hr/reports/...`, mounted at `/reports` by
 * the route codegen from the `reportsRoutes` export (routes.ts), so
 * the full prefix is `/api/reports/organizations/{orgId}/hr/reports`.
 * One file per endpoint (training precedent); the literal segments
 * (catalog, headcount, ..., snapshots/capture, snapshots) sit beside
 * the only parameterized segment, export/{reportKey}, which cannot
 * swallow them. The module gate entry `reports: ["hr_reports"]`
 * (module-gate.ts) refuses the whole group while the product module
 * is off, and the service refuses reads with the same semantics
 * (D-REP-14).
 */
export const createReportsRoutes = (deps: RouteDeps) => {
  const router = createOpenAPIRouter()

  router.route("/", getHrReportCatalogRoute(deps))
  router.route("/", getHrHeadcountReportRoute(deps))
  router.route("/", getHrTurnoverReportRoute(deps))
  router.route("/", getHrAbsenceReportRoute(deps))
  router.route("/", getHrLeaveLiabilityReportRoute(deps))
  router.route("/", getHrPayrollCostReportRoute(deps))
  router.route("/", getHrCertificatesReportRoute(deps))
  router.route("/", captureHrReportSnapshotRoute(deps))
  router.route("/", listHrReportSnapshotsRoute(deps))
  router.route("/", exportHrReportRoute(deps))

  return router
}

export const reportsRoutes = createReportsRoutes({
  reports: getReportsService(),
  requireAuth,
})

export default reportsRoutes
