export const ReportErrorCode = {
  HR_REPORT_NOT_FOUND: "HR_REPORT_NOT_FOUND",
  HR_REPORT_FORBIDDEN: "HR_REPORT_FORBIDDEN",
  HR_REPORT_MODULE_DISABLED: "HR_REPORT_MODULE_DISABLED",
  HR_REPORT_INVALID_STATE: "HR_REPORT_INVALID_STATE",
  HR_REPORT_INVALID_PERIOD: "HR_REPORT_INVALID_PERIOD",
  HR_REPORT_PERIOD_TOO_LONG: "HR_REPORT_PERIOD_TOO_LONG",
  HR_REPORT_SOURCE_MODULE_DISABLED: "HR_REPORT_SOURCE_MODULE_DISABLED",
  HR_REPORT_SOURCE_UNAVAILABLE: "HR_REPORT_SOURCE_UNAVAILABLE",
  HR_REPORT_SNAPSHOT_NOT_FOUND: "HR_REPORT_SNAPSHOT_NOT_FOUND",
  HR_REPORT_SNAPSHOT_FORBIDDEN: "HR_REPORT_SNAPSHOT_FORBIDDEN",
  HR_REPORT_SNAPSHOT_MODULE_DISABLED:
    "HR_REPORT_SNAPSHOT_MODULE_DISABLED",
  HR_REPORT_SNAPSHOT_INVALID_STATE: "HR_REPORT_SNAPSHOT_INVALID_STATE",
  HR_REPORT_SNAPSHOT_INVALID_MONTH: "HR_REPORT_SNAPSHOT_INVALID_MONTH",
} as const

export type ReportErrorCode =
  (typeof ReportErrorCode)[keyof typeof ReportErrorCode]

// Intended HTTP statuses (applied by the server error map, training
// precedent):
// 404 HR_REPORT_NOT_FOUND (unknown report key on export),
//     HR_REPORT_SNAPSHOT_NOT_FOUND
// 403 HR_REPORT_FORBIDDEN (scope denial, D-REP-5),
//     HR_REPORT_MODULE_DISABLED (hr_reports off, D-REP-14),
//     HR_REPORT_SOURCE_MODULE_DISABLED (soft dependency off,
//       D-REP-7),
//     HR_REPORT_SNAPSHOT_FORBIDDEN,
//     HR_REPORT_SNAPSHOT_MODULE_DISABLED
// 409 HR_REPORT_INVALID_STATE,
//     HR_REPORT_SNAPSHOT_INVALID_STATE
// 422 HR_REPORT_INVALID_PERIOD (from after to, or a period/as-of
//       combination the report cannot answer),
//     HR_REPORT_PERIOD_TOO_LONG (over 366 days, absence over 92,
//       D-REP-16),
//     HR_REPORT_SNAPSHOT_INVALID_MONTH (capture month not a past or
//       current month start in the organization time zone)
// 503 HR_REPORT_SOURCE_UNAVAILABLE (payroll cost until payroll #469
//       merges, D-REP-1/4; returned only after the read_payroll_cost
//       and read_sensitive checks pass, so AC2 holds first)
// (ROLE_PERMISSION_DENIED stays separate: the permission layer's own
// code, including a missing per-report read_* key, a missing
// export:hr-report key, and the payroll-cost sensitive leg.)
// One *_MODULE_DISABLED per surface (org-structure precedent):
// HR_REPORT_MODULE_DISABLED is the module-level gate code when the
// hr_reports product module is off; the snapshot family covers the
// snapshot capture/list surface. The *_FORBIDDEN codes are the
// module-level scope denials (D-REP-5); ordinary permission denial is
// ROLE_PERMISSION_DENIED.
// No money in v1 and no accounting posting (D-REP-11/16): leave
// liability is exact days only and payroll cost invents no figures.
