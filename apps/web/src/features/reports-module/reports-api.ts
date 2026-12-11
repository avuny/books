/**
 * The only file in this module that knows the shape of the
 * generated API client (@/api). Everything else consumes the
 * normalized values returned here.
 *
 * OperationIds (fixed 10-endpoint inventory, agreed for the server
 * stage — see `apps/web/src/api/model/reports.ts`):
 * getHrReportCatalog, getHrHeadcountReport, getHrTurnoverReport,
 * getHrAbsenceReport, getHrLeaveLiabilityReport,
 * getHrPayrollCostReport, getHrCertificatesReport,
 * captureHrReportSnapshot, listHrReportSnapshots, exportHrReport.
 * DTOs and field names match `packages/contracts/src/reports`
 * (R1, branch bot-007/hr-reports, head
 * 13b71af276a84bd832fa3c9420f05da36075f01a) exactly.
 *
 * Department/branch filter options reuse the org-structure options
 * endpoints through the generated client (departmentOptions /
 * branchOptions hooks, org-structure precedent), so this feature
 * never imports another feature. Branch is the HR work unit
 * (hr_branches), not an operational branch (OD-3).
 *
 * Export (D-REP-15) downloads the CSV blob from exportHrReport;
 * a server refusal (missing export/per-report/sensitive key,
 * source off/unavailable) is thrown to the caller and shown,
 * never swallowed.
 */
import { useMemo } from "react"
import {
  keepPreviousData,
  useQueryClient,
} from "@tanstack/react-query"
import type { PermissionSnapshot } from "@avuny/contracts"

import {
  exportHrReport,
  getListHrReportSnapshotsQueryKey,
  useBranchOptions,
  useCaptureHrReportSnapshot,
  useDepartmentOptions,
  useGetHrAbsenceReport,
  useGetHrCertificatesReport,
  useGetHrHeadcountReport,
  useGetHrLeaveLiabilityReport,
  useGetHrPayrollCostReport,
  useGetHrReportCatalog,
  useGetHrTurnoverReport,
  useGetMyPermissions,
  useListHrReportSnapshots,
} from "@/api"

import { deriveReportsAbilities } from "./lib/reports-permissions.js"
import type {
  ReportCatalogResponse,
  ReportFiltersState,
  ReportKey,
  ReportResponse,
  ReportSnapshotListResponse,
  ReportsAbilities,
} from "./types.js"

export function normalizeStatement(s: {
  effect?: string
  resource: string
  action: string
  resourceId?: string
}): PermissionSnapshot["statements"][number] {
  return {
    effect: s.effect === "deny" ? ("deny" as const) : ("allow" as const),
    resource: s.resource as PermissionSnapshot["statements"][number]["resource"],
    action: s.action as PermissionSnapshot["statements"][number]["action"],
    resourceId: s.resourceId ?? "*",
  }
}

/* ------------------------------ pure helpers ----------------------------- */

/** Query params for one report: empty filters are stripped. */
export function buildReportParams(
  filters: ReportFiltersState,
  page: number,
  pageSize: number,
  reportKey: ReportKey,
): Record<string, string | number> {
  const params: Record<string, string | number> = { page, pageSize }
  if (filters.from) params.from = filters.from
  if (filters.to) params.to = filters.to
  if (filters.asOf) params.asOf = filters.asOf
  if (filters.departmentId) params.departmentId = filters.departmentId
  if (filters.branchId) params.branchId = filters.branchId
  if (reportKey === "certificates") params.withinDays = filters.withinDays
  return params
}

const KNOWN_REPORT_ERROR_CODE_LIST = [
  "HR_REPORT_NOT_FOUND",
  "HR_REPORT_FORBIDDEN",
  "HR_REPORT_MODULE_DISABLED",
  "HR_REPORT_INVALID_STATE",
  "HR_REPORT_INVALID_PERIOD",
  "HR_REPORT_PERIOD_TOO_LONG",
  "HR_REPORT_SOURCE_MODULE_DISABLED",
  "HR_REPORT_SOURCE_UNAVAILABLE",
  "HR_REPORT_SNAPSHOT_NOT_FOUND",
  "HR_REPORT_SNAPSHOT_FORBIDDEN",
  "HR_REPORT_SNAPSHOT_MODULE_DISABLED",
  "HR_REPORT_SNAPSHOT_INVALID_STATE",
  "HR_REPORT_SNAPSHOT_INVALID_MONTH",
] as const

type KnownReportErrorCode = (typeof KNOWN_REPORT_ERROR_CODE_LIST)[number]

/** Typed i18n key union, so t(errorKey) typechecks in components. */
export type ReportErrorMessageKey = `errors.${KnownReportErrorCode}`

const KNOWN_REPORT_ERROR_CODES: ReadonlySet<string> = new Set(
  KNOWN_REPORT_ERROR_CODE_LIST,
)

/**
 * The server error code from whatever shape the client threw
 * (axios/orval envelope, bare body, or a plain code), or null.
 * The refusal itself is never hidden: callers render the localized
 * `errors.<code>` copy when the code is a known reports code.
 */
export function extractReportErrorCode(error: unknown): string | null {
  if (typeof error !== "object" || error === null) return null
  const record = error as Record<string, unknown>
  // The API envelope carries the code at the top level
  // ({ success: false, code, message, type }); the generated
  // client surfaces that body under `data` (or axios-style
  // `response.data`), so read `code` there FIRST. The thrown
  // AxiosError carries its own transport `code`
  // ("ERR_BAD_REQUEST" / "ERR_BAD_RESPONSE") at the top level:
  // reading record.code first shadows the server code, the
  // known-code check then fails, and the localized refusal reason
  // never renders (CI fix round 3: AC2 payroll unavailable and the
  // module gate both lost their reason line this way). The bare
  // top-level code is only a last resort for plain thrown bodies.
  const data = record.data as Record<string, unknown> | undefined
  const responseData = (
    record.response as Record<string, unknown> | undefined
  )?.data as Record<string, unknown> | undefined
  const candidates: unknown[] = [
    responseData?.code,
    responseData?.error,
    data?.code,
    data?.error,
    record.error,
    record.code,
  ]
  for (const candidate of candidates) {
    if (typeof candidate === "string" && candidate) return candidate
    if (typeof candidate === "object" && candidate !== null) {
      const code = (candidate as Record<string, unknown>).code
      if (typeof code === "string" && code) return code
    }
  }
  return null
}

/** i18n key under the reports namespace for a known error code. */
export function reportErrorMessageKey(
  error: unknown,
): ReportErrorMessageKey | null {
  const code = extractReportErrorCode(error)
  return code && KNOWN_REPORT_ERROR_CODES.has(code)
    ? (`errors.${code}` as ReportErrorMessageKey)
    : null
}

/** Filename from a Content-Disposition header, or null. */
export function filenameFromContentDisposition(
  header: string | null | undefined,
): string | null {
  if (!header) return null
  const match = /filename\*?=(?:UTF-8'')?"?([^";]+)"?/i.exec(header)
  return match?.[1]?.trim() || null
}

/* -------------------------------- queries -------------------------------- */

/** The catalog: per-report availability and permitted flags. */
export function useReportCatalogQuery(orgId: string) {
  const query = useGetHrReportCatalog(orgId, {
    query: { placeholderData: keepPreviousData },
  })
  const catalog = query.data?.data as ReportCatalogResponse | undefined
  return {
    catalog: catalog ?? null,
    isLoading: query.isLoading,
    isError: query.isError,
    error: query.error,
    refetch: query.refetch,
  }
}

export interface ReportQueryParams {
  page: number // 1-based
  pageSize: number
  filters: ReportFiltersState
  /** Cosmetic gate only; the server still refuses on its own. */
  enabled: boolean
}

/**
 * One report's bounded rows. All six hooks are called (rules of
 * hooks); only the selected report is enabled. A locked report is
 * not fetched (the catalog already says so), but an unavailable
 * report the caller may read IS fetched so the server refusal
 * (source off/unavailable) is shown, never hidden.
 */
export function useReportQuery(
  orgId: string,
  reportKey: ReportKey,
  { page, pageSize, filters, enabled }: ReportQueryParams,
) {
  const params = buildReportParams(filters, page, pageSize, reportKey)
  const optionsFor = (key: ReportKey) => ({
    query: {
      enabled: enabled && reportKey === key,
      placeholderData: keepPreviousData,
    },
  })
  const headcount = useGetHrHeadcountReport(
    orgId,
    params,
    optionsFor("headcount"),
  )
  const turnover = useGetHrTurnoverReport(
    orgId,
    params,
    optionsFor("turnover"),
  )
  const absence = useGetHrAbsenceReport(orgId, params, optionsFor("absence"))
  const leaveLiability = useGetHrLeaveLiabilityReport(
    orgId,
    params,
    optionsFor("leave_liability"),
  )
  const payrollCost = useGetHrPayrollCostReport(
    orgId,
    params,
    optionsFor("payroll_cost"),
  )
  const certificates = useGetHrCertificatesReport(
    orgId,
    params,
    optionsFor("certificates"),
  )
  const query = {
    headcount,
    turnover,
    absence,
    leave_liability: leaveLiability,
    payroll_cost: payrollCost,
    certificates,
  }[reportKey]
  const report = query.data?.data as ReportResponse | undefined
  return {
    report: report ?? null,
    isLoading: query.isLoading,
    isFetching: query.isFetching,
    isError: query.isError,
    error: query.error,
    refetch: query.refetch,
  }
}

/** Snapshot history (plain read:hr-report, D-REP-2). */
export function useReportSnapshotsQuery(
  orgId: string,
  { page, pageSize, enabled }: { page: number; pageSize: number; enabled: boolean },
) {
  const query = useListHrReportSnapshots(
    orgId,
    { page, pageSize },
    { query: { enabled, placeholderData: keepPreviousData } },
  )
  const data = query.data?.data as ReportSnapshotListResponse | undefined
  return {
    snapshots: data?.snapshots ?? [],
    total: data?.pagination.total ?? 0,
    scope: data?.scope ?? null,
    isLoading: query.isLoading,
    isError: query.isError,
    error: query.error,
    refetch: query.refetch,
  }
}

/** What the signed-in user may do; used ONLY to show/hide UI. */
export function useReportsAbilities(orgId: string): ReportsAbilities {
  const query = useGetMyPermissions(orgId)
  const snapshot = query.data?.data
  return useMemo(() => {
    if (!snapshot) {
      return {
        canReadHub: false,
        canReadHeadcount: false,
        canReadTurnover: false,
        canReadAbsence: false,
        canReadLeaveLiability: false,
        canReadPayrollCost: false,
        canReadCertificates: false,
        canReadSensitive: false,
        canOpenPayrollCost: false,
        canCaptureSnapshot: false,
        canExport: false,
      }
    }
    const s: PermissionSnapshot = {
      isOwner: snapshot.isOwner,
      statements: snapshot.statements.map(normalizeStatement),
    }
    return deriveReportsAbilities(s)
  }, [snapshot])
}

/* --------------------------- filter options ------------------------------ */

const FILTER_OPTIONS_LIMIT = 50

export interface FilterOption {
  id: string
  name: string
}

/**
 * Department options for the filter select, from the existing
 * org-structure options endpoint (first page, org-structure
 * display-names precedent).
 */
export function useDepartmentFilterOptions(orgId: string) {
  const query = useDepartmentOptions(
    orgId,
    { limit: FILTER_OPTIONS_LIMIT },
    { query: { placeholderData: keepPreviousData } },
  )
  const options: FilterOption[] = useMemo(
    () =>
      (query.data?.data.items ?? []).map((item) => ({
        id: item.id,
        name: item.name,
      })),
    [query.data],
  )
  return {
    options,
    isLoading: query.isLoading,
    isError: query.isError,
    refetch: query.refetch,
  }
}

/** HR-branch (work unit) options for the filter select. */
export function useBranchFilterOptions(orgId: string) {
  const query = useBranchOptions(
    orgId,
    { limit: FILTER_OPTIONS_LIMIT },
    { query: { placeholderData: keepPreviousData } },
  )
  const options: FilterOption[] = useMemo(
    () =>
      (query.data?.data.items ?? []).map((item) => ({
        id: item.id,
        name: item.name,
      })),
    [query.data],
  )
  return {
    options,
    isLoading: query.isLoading,
    isError: query.isError,
    refetch: query.refetch,
  }
}

/* ------------------------------- mutations ------------------------------- */

/** Capture a month-end snapshot version (create:hr-report). */
export function useCaptureReportSnapshot(orgId: string) {
  const queryClient = useQueryClient()
  return useCaptureHrReportSnapshot({
    mutation: {
      onSuccess: () =>
        queryClient.invalidateQueries({
          queryKey: getListHrReportSnapshotsQueryKey(orgId),
        }),
    },
  })
}

/* --------------------------------- export -------------------------------- */

/**
 * Download the CSV export of one report's bounded rows
 * (export:hr-report + matching read_* key, D-REP-15). Resolves
 * with the downloaded filename; rejects with the server refusal
 * (error code preserved) so the caller can show it accessibly.
 */
export async function downloadReportExport(
  orgId: string,
  reportKey: ReportKey,
  filters: ReportFiltersState,
): Promise<string> {
  const params = buildReportParams(filters, 1, 100, reportKey)
  // Orval emits a blob response for the CSV operation; the option
  // is passed through so a JSON refusal body stays readable.
  const result: unknown = await exportHrReport(orgId, reportKey, params, {
    responseType: "blob",
  } as never)
  const blob =
    result instanceof Blob
      ? result
      : (result as { data?: unknown })?.data instanceof Blob
        ? ((result as { data: Blob }).data as Blob)
        : null
  if (!blob) throw result
  if (blob.type.includes("json")) {
    // A refusal delivered as a JSON blob: surface its error code.
    const text = await blob.text()
    try {
      throw JSON.parse(text) as unknown
    } catch (parsed) {
      if (parsed instanceof SyntaxError) throw result
      throw parsed
    }
  }
  const headers = (result as { headers?: Record<string, string> })?.headers
  const filename =
    filenameFromContentDisposition(
      headers?.["content-disposition"] ?? headers?.["Content-Disposition"],
    ) ?? `${reportKey}.csv`
  const url = URL.createObjectURL(blob)
  try {
    const anchor = document.createElement("a")
    anchor.href = url
    anchor.download = filename
    document.body.appendChild(anchor)
    anchor.click()
    anchor.remove()
  } finally {
    URL.revokeObjectURL(url)
  }
  return filename
}
