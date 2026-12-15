/**
 * Reports module barrel (HR 14, #476): hono routes (10 endpoints
 * under `/organizations/{orgId}/hr/reports/...`, mounted at
 * `/reports` by the route codegen from the `reportsRoutes` export
 * below), service, snapshot repository, rules, permissions,
 * canDisable, module facts, deps singletons and testing fakes.
 * OperationIds: getHrReportCatalog, getHrHeadcountReport,
 * getHrTurnoverReport, getHrAbsenceReport,
 * getHrLeaveLiabilityReport, getHrPayrollCostReport,
 * getHrCertificatesReport, captureHrReportSnapshot,
 * listHrReportSnapshots, exportHrReport.
 */
export {
  reportsRoutes,
  createReportsRoutes,
} from "./hono-routes/index.js"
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
