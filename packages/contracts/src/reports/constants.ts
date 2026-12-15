import type { ActivityLogAction } from "../activity-log/index.js"
import type { ProductModuleKey } from "../modules/product-modules.js"

// HR reports (HR 14, #476). Report keys, bounds and definitions are
// proposals D-REP-1..16 (design package, #476 comment 7621925890),
// implemented as defaults pending rotation review. D-HR-23 (first
// reports headcount, absence, leave liability) is APPROVED 2026-12-01;
// the six SPEC section 5 keys ship as one hub (D-REP-1). Nothing here
// is a statutory figure: no tax, social-insurance, leave-entitlement
// or end-of-service value is defined or activated by this module.
// Money is absent in v1 (D-REP-11/16): payroll cost is a gated shell
// until payroll (#469) merges, and leave liability is exact days only.

/** The six report keys (SPEC section 5, D-REP-1). Stable in URLs. */
export const REPORT_KEYS = [
  "headcount",
  "turnover",
  "absence",
  "leave_liability",
  "payroll_cost",
  "certificates",
] as const
export type ReportKey = (typeof REPORT_KEYS)[number]

/**
 * Per-report permission keys (D-REP-3): hyphenated resource form, one
 * read action per report key on the `hr_report` registry resource.
 * Plain `read:hr-report` only opens the hub/sidebar; it grants no
 * report data (Viewer keeps plain read only). Payroll cost additionally
 * requires `read_sensitive:hr-report` until payroll lands (D-REP-4),
 * when the sensitive leg moves to payroll's own sensitive key.
 */
export const REPORT_PERMISSION_KEYS = {
  headcount: "read_headcount:hr-report",
  turnover: "read_turnover:hr-report",
  absence: "read_absence:hr-report",
  leave_liability: "read_leave_liability:hr-report",
  payroll_cost: "read_payroll_cost:hr-report",
  certificates: "read_certificates:hr-report",
} as const satisfies Record<ReportKey, string>

/**
 * Owning product module each report reads through (D-REP-6/7).
 * Headcount/turnover read hr_core (the hard dependency); absence,
 * leave liability and certificates soft-depend on hr_attendance,
 * hr_leave and hr_training. Payroll cost's source (hr_payroll) is not
 * merged, so it is not a declared dependency yet: the catalog marks it
 * SOURCE_UNAVAILABLE and its endpoint refuses after the permission
 * checks (D-REP-1/4). Reports never read another module's tables
 * directly (AC4); the server stage uses narrow ports over owning
 * repositories.
 */
export const REPORT_SOURCE_MODULES = {
  headcount: "hr_core",
  turnover: "hr_core",
  absence: "hr_attendance",
  leave_liability: "hr_leave",
  payroll_cost: "hr_payroll",
  certificates: "hr_training",
} as const satisfies Record<ReportKey, ProductModuleKey>

/**
 * Additional source modules a report derives from, beyond its
 * primary REPORT_SOURCE_MODULES entry. Absence derives from shift
 * attendance AND approved leave (D-REP-10): with hr_leave off it
 * must refuse / read SOURCE_MODULE_DISABLED rather than classify
 * approved-leave days as absent — the catalog, the endpoint gate
 * and the hr_absence widget `requires` all name both inputs
 * (CI fix round 3).
 */
export const REPORT_ADDITIONAL_SOURCE_MODULES: Partial<
  Record<ReportKey, readonly ProductModuleKey[]>
> = {
  absence: ["hr_leave"],
}

/**
 * Catalog availability per report (D-REP-7): AVAILABLE when the source
 * module is enabled, SOURCE_MODULE_DISABLED when a soft dependency is
 * off (endpoint refuses HR_REPORT_SOURCE_MODULE_DISABLED), and
 * SOURCE_UNAVAILABLE when the source module does not exist yet
 * (payroll_cost until #469; endpoint refuses
 * HR_REPORT_SOURCE_UNAVAILABLE after its permission checks).
 */
export const REPORT_AVAILABILITY_STATUSES = [
  "AVAILABLE",
  "SOURCE_MODULE_DISABLED",
  "SOURCE_UNAVAILABLE",
] as const
export type ReportAvailability =
  (typeof REPORT_AVAILABILITY_STATUSES)[number]

/** Scope applied in the reports service to every aggregate (D-REP-5). */
export const REPORT_SCOPES = ["all", "direct-reports", "own"] as const
export type ReportScope = (typeof REPORT_SCOPES)[number]

/**
 * Employee statuses counted as headcount (D-REP-8): ACTIVE, ON_LEAVE
 * and SUSPENDED. DRAFT and TERMINATED are excluded. Movement is hires
 * and terminations by hire/termination date inside the period.
 */
export const HEADCOUNT_COUNTED_STATUSES = [
  "ACTIVE",
  "ON_LEAVE",
  "SUSPENDED",
] as const
export type HeadcountCountedStatus =
  (typeof HEADCOUNT_COUNTED_STATUSES)[number]

/**
 * Snapshot lifecycle (D-REP-2): a capture writes one immutable version
 * for a month; re-capturing the same month creates the next version,
 * never edits history. CAPTURED is the only state in v1.
 */
export const REPORT_SNAPSHOT_STATUSES = ["CAPTURED"] as const
export type ReportSnapshotStatus =
  (typeof REPORT_SNAPSHOT_STATUSES)[number]

/**
 * Status stored on a snapshot entry: the employee's counted status at
 * capture time. Entries carry employee/department/branch/manager soft
 * references and this status only — no sensitive fields (D-REP-2).
 */
export const REPORT_SNAPSHOT_ENTRY_STATUSES = HEADCOUNT_COUNTED_STATUSES
export type ReportSnapshotEntryStatus = HeadcountCountedStatus

/** Where a headcount answer came from: a month-end snapshot or live. */
export const HEADCOUNT_SOURCES = ["snapshot", "live"] as const
export type HeadcountSource = (typeof HEADCOUNT_SOURCES)[number]

/** Certificate report row kinds (D-REP-12): one paginated row list. */
export const CERTIFICATE_REPORT_ROW_KINDS = [
  "EXPIRING_CERTIFICATE",
  "MANDATORY_GAP",
] as const
export type CertificateReportRowKind =
  (typeof CERTIFICATE_REPORT_ROW_KINDS)[number]

// Audit events (D-REP-15). The action strings are derived from the
// registry (modules/registry.ts) actions on hr_report; shipped names
// are permanent. Ordinary reads are never logged and no sensitive
// values appear in metadata. `SENSITIVE_READ` is the payroll-cost
// sensitive read: it will log once payroll figures exist (#469);
// nothing emits it yet (D-SEC-1/2, #464).
export const REPORT_AUDIT_EVENTS = {
  SNAPSHOT_CAPTURED: "hr_report.snapshot_captured",
  EXPORTED: "hr_report.exported",
  SENSITIVE_READ: "hr_report.sensitive_read",
} as const satisfies Record<string, ActivityLogAction>

// Bounds (D-REP-16, SPEC R5): every report is bounded by period and
// paginated. Business dates are organization-timezone dates.
export const REPORT_MAX_PERIOD_DAYS = 366
export const REPORT_ABSENCE_MAX_PERIOD_DAYS = 92
export const REPORT_DEFAULT_PAGE = 1
export const REPORT_DEFAULT_PAGE_SIZE = 20
export const REPORT_MAX_PAGE_SIZE = 100
export const REPORT_CERTIFICATES_WITHIN_DAYS_DEFAULT = 30
export const REPORT_CERTIFICATES_WITHIN_DAYS_MIN = 0
export const REPORT_CERTIFICATES_WITHIN_DAYS_MAX = 365

// Limits that back database check constraints (single source: the DB
// schema and the Zod schemas both import these).
export const REPORT_SNAPSHOT_VERSION_MIN = 1
export const REPORT_SNAPSHOT_ENTRY_COUNT_MIN = 0
