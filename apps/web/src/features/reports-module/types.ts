import type {
  AbsenceReportResponse,
  AbsenceRow,
  CaptureReportSnapshotInput,
  CaptureReportSnapshotResponse,
  CertificateReportRow,
  CertificatesReportQuery,
  CertificatesReportResponse,
  HeadcountCountedStatus,
  HeadcountReportResponse,
  HeadcountRow,
  HeadcountSource,
  LeaveLiabilityReportResponse,
  LeaveLiabilityRow,
  PayrollCostReportResponse,
  PayrollCostRow,
  ReportAvailability,
  ReportCatalogEntry,
  ReportCatalogResponse,
  ReportExportQuery,
  ReportFilters,
  ReportKey,
  ReportPagination,
  ReportPeriod,
  ReportQuery,
  ReportScope,
  ReportSnapshotDto,
  ReportSnapshotListQuery,
  ReportSnapshotListResponse,
  ReportSnapshotStatus,
  ReportSource,
  TurnoverReportResponse,
  TurnoverRow,
} from "@avuny/contracts/reports"
import {
  CERTIFICATE_REPORT_ROW_KINDS,
  HEADCOUNT_COUNTED_STATUSES,
  HEADCOUNT_SOURCES,
  REPORT_AVAILABILITY_STATUSES,
  REPORT_CERTIFICATES_WITHIN_DAYS_DEFAULT,
  REPORT_CERTIFICATES_WITHIN_DAYS_MAX,
  REPORT_CERTIFICATES_WITHIN_DAYS_MIN,
  REPORT_DEFAULT_PAGE_SIZE,
  REPORT_KEYS,
  REPORT_PERMISSION_KEYS,
  REPORT_SCOPES,
  REPORT_SNAPSHOT_STATUSES,
  REPORT_SOURCE_MODULES,
} from "@avuny/contracts/reports"

export type {
  AbsenceReportResponse,
  AbsenceRow,
  CaptureReportSnapshotInput,
  CaptureReportSnapshotResponse,
  CertificateReportRow,
  CertificatesReportQuery,
  CertificatesReportResponse,
  HeadcountCountedStatus,
  HeadcountReportResponse,
  HeadcountRow,
  HeadcountSource,
  LeaveLiabilityReportResponse,
  LeaveLiabilityRow,
  PayrollCostReportResponse,
  PayrollCostRow,
  ReportAvailability,
  ReportCatalogEntry,
  ReportCatalogResponse,
  ReportExportQuery,
  ReportFilters,
  ReportKey,
  ReportPagination,
  ReportPeriod,
  ReportQuery,
  ReportScope,
  ReportSnapshotDto,
  ReportSnapshotListQuery,
  ReportSnapshotListResponse,
  ReportSnapshotStatus,
  ReportSource,
  TurnoverReportResponse,
  TurnoverRow,
}
export {
  CERTIFICATE_REPORT_ROW_KINDS,
  HEADCOUNT_COUNTED_STATUSES,
  HEADCOUNT_SOURCES,
  REPORT_AVAILABILITY_STATUSES,
  REPORT_CERTIFICATES_WITHIN_DAYS_DEFAULT,
  REPORT_CERTIFICATES_WITHIN_DAYS_MAX,
  REPORT_CERTIFICATES_WITHIN_DAYS_MIN,
  REPORT_DEFAULT_PAGE_SIZE,
  REPORT_KEYS,
  REPORT_PERMISSION_KEYS,
  REPORT_SCOPES,
  REPORT_SNAPSHOT_STATUSES,
  REPORT_SOURCE_MODULES,
}

// Contracts is the source of truth (R1, branch bot-007/hr-reports,
// head 13b71af276a84bd832fa3c9420f05da36075f01a); the web never
// redefines a shape. Six report keys behind one hub (D-REP-1);
// payroll cost is a gated shell until payroll (#469) merges, leave
// liability is exact days with no money and no journal
// (D-REP-11), and no sensitive field appears in any row (H7).

// UI-only types live here, never in the contracts.

/** Any report response, discriminated by `reportKey`. */
export type ReportResponse =
  | HeadcountReportResponse
  | TurnoverReportResponse
  | AbsenceReportResponse
  | LeaveLiabilityReportResponse
  | PayrollCostReportResponse
  | CertificatesReportResponse

/** Table or accessible bar view of the same bounded rows. */
export type ReportViewMode = "table" | "chart"

/**
 * Filter state for the hub. Empty strings mean "not set"; the API
 * layer strips them before sending. Branch is the HR work unit
 * (hr_branches), explicitly not an operational branch (OD-3).
 */
export interface ReportFiltersState {
  from: string
  to: string
  asOf: string
  departmentId: string
  branchId: string
  /** Certificates only (D-REP-12); ignored by the other reports. */
  withinDays: number
}

export const EMPTY_REPORT_FILTERS: ReportFiltersState = {
  from: "",
  to: "",
  asOf: "",
  departmentId: "",
  branchId: "",
  withinDays: REPORT_CERTIFICATES_WITHIN_DAYS_DEFAULT,
}

/**
 * What the signed-in user may do with reports; used ONLY to
 * show/hide UI (cosmetic). The server enforces every key and its
 * refusal is always surfaced, never hidden. Plain `read:hr-report`
 * opens the hub only and grants no report data (D-REP-3, Viewer
 * keeps plain read only); payroll cost additionally needs
 * `read_sensitive:hr-report` until payroll lands (D-REP-4, AC2).
 */
export interface ReportsAbilities {
  canReadHub: boolean
  canReadHeadcount: boolean
  canReadTurnover: boolean
  canReadAbsence: boolean
  canReadLeaveLiability: boolean
  canReadPayrollCost: boolean
  canReadCertificates: boolean
  canReadSensitive: boolean
  /** read_payroll_cost AND read_sensitive (D-REP-4). */
  canOpenPayrollCost: boolean
  /** Snapshot capture (`create:hr-report`, D-REP-2/15). */
  canCaptureSnapshot: boolean
  /** CSV export (`export:hr-report`, D-REP-15); per-report leg too. */
  canExport: boolean
}
