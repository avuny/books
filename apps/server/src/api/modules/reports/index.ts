/**
 * Reports module barrel (HR 14, #476): service, snapshot repository,
 * rules, permissions, canDisable, module facts, deps singletons and
 * testing fakes.
 *
 * There is deliberately no `reportsRoutes` export yet: the routes
 * stage adds `hono-routes/` (one file per endpoint under
 * `/organizations/{orgId}/hr/reports/...`) and the barrel export the
 * route codegen scans for, together with the routes.ts codegen
 * import/mount. A placeholder routes export would mount an empty
 * router and hide that the endpoints do not exist yet. The routes
 * stage uses the fixed operationIds (web model stand-in):
 * getHrReportCatalog, getHrHeadcountReport, getHrTurnoverReport,
 * getHrAbsenceReport, getHrLeaveLiabilityReport,
 * getHrPayrollCostReport, getHrCertificatesReport,
 * captureHrReportSnapshot, listHrReportSnapshots, exportHrReport.
 */
export {
  ReportErrorCode,
  reportsErrorsHttpMap,
  reportSnapshotErrorsHttpMap,
} from "./reports.errors.js"
export { reportsErrorMap } from "./reports.error-map.js"
export { REPORTS_PERMISSIONS, reportPermissionKey } from "./reports.permissions.js"
export { createReportsService } from "./reports.service.js"
export type { ReportExportResult, ReportWidgetId } from "./reports.service.js"
export { createReportSnapshotRepository } from "./reports.snapshot-repository.js"
export type {
  SnapshotEntryInput,
  SnapshotScopeFilter,
} from "./reports.snapshot-repository.js"
export { reportsRules } from "./reports.rules.js"
export { canDisableReports } from "./reports.can-disable.js"
export { reportsModuleFacts } from "./reports.module-facts.js"
export {
  reportsService,
  getReportsService,
  reportSnapshotRepository,
  getReportSnapshotRepository,
  getReportsCanDisable,
} from "./deps.js"
export {
  createFakeReportSnapshotRepository,
  createFakeReportsDeps,
  makeReportEmployee,
  makeSnapshotRow,
  FakeActivityLog,
  FakePermissionChecker,
  FakeModuleGate,
  FakeEmployeeReportPort,
  FakeOrgStructureReportPort,
  FakeAttendanceReportPort,
  FakeLeaveReportPort,
  FakeTrainingReportPort,
  FakeOrganizationPort,
  FakeScopeResolver,
  FakeClock,
  REPORTS_TEST_NOW,
} from "./testing.js"
export type {
  ReportsService,
  ReportsServiceDeps,
  ReportSnapshotRepository,
  PermissionChecker,
  ModuleGate,
  EmployeeReportPort,
  OrgStructureReportPort,
  AttendanceReportPort,
  LeaveReportPort,
  TrainingReportPort,
  OrganizationPort,
  ReportsScopeResolver,
  Clock,
  CanDisableResult,
  CanDisableBlocker,
  ReportEmployeeFilter,
  ReportEmployeeSummary,
  HeadcountAggregateRow,
  TurnoverAggregateRow,
  AbsenceAssignmentInput,
  AbsenceRecordInput,
  ApprovedLeaveInput,
  LeaveBalanceInput,
  ExpiringCertificateInput,
  MandatoryCourseInput,
  ActivityLog,
  ActivityLogEntry,
} from "./reports.types.js"
export type { FakeReportsDeps, FakeReportEmployee, SpecResult } from "./testing.js"
