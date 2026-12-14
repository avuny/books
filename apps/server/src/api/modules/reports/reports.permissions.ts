import type { PermissionKey } from "@avuny/contracts"
import { REPORT_PERMISSION_KEYS, type ReportKey } from "@avuny/contracts/reports"

/**
 * Reports permission keys (HR 14, #476, D-REP-3/4). Resource parts are
 * kebab-case, like training ("list:hr-course"); the registry resource
 * is hr_report (REGISTRY.md, NAV.md).
 *
 * Plain `read:hr-report` only opens the hub/sidebar and the catalog /
 * snapshot list; it grants no report data, so a Viewer (plain read
 * only) sees no figures. Each report checks its own `read_*` key
 * before any module gate (SPEC R1). Payroll cost additionally checks
 * the interim `read_sensitive:hr-report` leg until payroll (#469)
 * lands, when the sensitive leg moves to payroll's own sensitive key
 * (D-REP-4, AC2). Snapshot capture checks `create:hr-report`; CSV
 * export checks `export:hr-report` plus the matching per-report key
 * (and the sensitive leg for payroll cost) (D-REP-15).
 */
export const REPORTS_PERMISSIONS = {
  READ: "read:hr-report",
  READ_HEADCOUNT: REPORT_PERMISSION_KEYS.headcount,
  READ_TURNOVER: REPORT_PERMISSION_KEYS.turnover,
  READ_ABSENCE: REPORT_PERMISSION_KEYS.absence,
  READ_LEAVE_LIABILITY: REPORT_PERMISSION_KEYS.leave_liability,
  READ_PAYROLL_COST: REPORT_PERMISSION_KEYS.payroll_cost,
  READ_CERTIFICATES: REPORT_PERMISSION_KEYS.certificates,
  CREATE: "create:hr-report",
  EXPORT: "export:hr-report",
  READ_SENSITIVE: "read_sensitive:hr-report",
} as const satisfies Record<string, PermissionKey>

/** The per-report read key for one report key (D-REP-3). */
export const reportPermissionKey = (reportKey: ReportKey): PermissionKey =>
  REPORT_PERMISSION_KEYS[reportKey] as PermissionKey
