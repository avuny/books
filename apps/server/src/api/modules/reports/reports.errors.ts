import { ReportErrorCode } from "@avuny/contracts/reports"
import type { ErrorMeta } from "@avuny/utils"

export { ReportErrorCode }

/**
 * HTTP metadata for every reports domain error (training precedent).
 * Statuses follow the contracts error table: not-found is 404,
 * module/source disabled and scope denial is 403, invalid state is
 * 409, period/month problems are 422, and the payroll-cost gated
 * shell is 503 until payroll (#469) merges (D-REP-1/4).
 *
 * ROLE_PERMISSION_DENIED stays separate: it is the permission layer's
 * own code, including a missing per-report `read_*` key, a missing
 * `export:hr-report` key, and the payroll-cost sensitive leg. The
 * service checks permission before every module/source gate, so a
 * caller without the key never learns whether a source is off.
 */
export const reportsErrorsHttpMap = {
  HR_REPORT_NOT_FOUND: {
    statusCode: 404,
    responseMessage: "Report not found",
  },
  HR_REPORT_FORBIDDEN: {
    statusCode: 403,
    responseMessage: "You do not have access to this report",
  },
  HR_REPORT_MODULE_DISABLED: {
    statusCode: 403,
    responseMessage: "HR reports is not enabled for this organization",
  },
  HR_REPORT_INVALID_STATE: {
    statusCode: 409,
    responseMessage: "This report cannot be opened in its current state",
  },
  HR_REPORT_INVALID_PERIOD: {
    statusCode: 422,
    responseMessage: "The period is not valid",
  },
  HR_REPORT_PERIOD_TOO_LONG: {
    statusCode: 422,
    responseMessage: "The period is too long for this report",
  },
  HR_REPORT_SOURCE_MODULE_DISABLED: {
    statusCode: 403,
    responseMessage:
      "The module this report reads from is not enabled for this organization",
  },
  HR_REPORT_SOURCE_UNAVAILABLE: {
    statusCode: 503,
    responseMessage: "This report is not available yet",
  },
} as const satisfies Record<
  | "HR_REPORT_NOT_FOUND"
  | "HR_REPORT_FORBIDDEN"
  | "HR_REPORT_MODULE_DISABLED"
  | "HR_REPORT_INVALID_STATE"
  | "HR_REPORT_INVALID_PERIOD"
  | "HR_REPORT_PERIOD_TOO_LONG"
  | "HR_REPORT_SOURCE_MODULE_DISABLED"
  | "HR_REPORT_SOURCE_UNAVAILABLE",
  ErrorMeta
>

/** The snapshot capture/list surface carries its own family (D-REP-2). */
export const reportSnapshotErrorsHttpMap = {
  HR_REPORT_SNAPSHOT_NOT_FOUND: {
    statusCode: 404,
    responseMessage: "Snapshot not found",
  },
  HR_REPORT_SNAPSHOT_FORBIDDEN: {
    statusCode: 403,
    responseMessage: "You do not have access to snapshots",
  },
  HR_REPORT_SNAPSHOT_MODULE_DISABLED: {
    statusCode: 403,
    responseMessage: "HR reports is not enabled for this organization",
  },
  HR_REPORT_SNAPSHOT_INVALID_STATE: {
    statusCode: 409,
    responseMessage: "This snapshot cannot be captured in its current state",
  },
  HR_REPORT_SNAPSHOT_INVALID_MONTH: {
    statusCode: 422,
    responseMessage: "Choose a valid month to capture",
  },
} as const satisfies Record<
  | "HR_REPORT_SNAPSHOT_NOT_FOUND"
  | "HR_REPORT_SNAPSHOT_FORBIDDEN"
  | "HR_REPORT_SNAPSHOT_MODULE_DISABLED"
  | "HR_REPORT_SNAPSHOT_INVALID_STATE"
  | "HR_REPORT_SNAPSHOT_INVALID_MONTH",
  ErrorMeta
>
