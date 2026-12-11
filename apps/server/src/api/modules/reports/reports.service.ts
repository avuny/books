import { fail, ok, type Result } from "@avuny/utils"
import {
  HEADCOUNT_COUNTED_STATUSES,
  REPORT_ADDITIONAL_SOURCE_MODULES,
  REPORT_AUDIT_EVENTS,
  REPORT_KEYS,
  REPORT_SOURCE_MODULES,
  ReportErrorCode,
  type AbsenceReportResponse,
  type CaptureReportSnapshotInput,
  type CaptureReportSnapshotResponse,
  type CertificatesReportQuery,
  type CertificatesReportResponse,
  type HeadcountReportResponse,
  type LeaveLiabilityReportResponse,
  type PayrollCostReportResponse,
  type ReportCatalogResponse,
  type ReportExportQuery,
  type ReportKey,
  type ReportQuery,
  type ReportScope,
  type ReportSnapshotDto,
  type ReportSnapshotListQuery,
  type ReportSnapshotListResponse,
  type TurnoverReportResponse,
} from "@avuny/contracts/reports"
import { RoleErrorCode, type PermissionKey } from "@avuny/contracts"
import {
  REPORTS_PERMISSIONS as P,
  reportPermissionKey,
} from "./reports.permissions.js"
import {
  addDaysToDate,
  checkPeriod,
  countedStatuses,
  dateInTimeZone,
  deriveAbsence,
  groupLeaveLiability,
  isCapturableMonth,
  isIsoDate,
  isMonthEnd,
  monthStartOf,
  normalizePagination,
  normalizeWithinDays,
  pageOf,
  toCsv,
  turnoverFigures,
} from "./reports.rules.js"
import type {
  ReportEmployeeFilter,
  ReportsServiceDeps,
} from "./reports.types.js"

type Code = ReportErrorCode | RoleErrorCode

type Failure = { ok: false; error: Code; msg: string }
type Outcome<T> = { ok: true; value: T } | Failure

const failure = (error: Code, msg: string): Failure => ({
  ok: false as const,
  error,
  msg,
})
const forbidden = (): Failure =>
  failure(
    RoleErrorCode.ROLE_PERMISSION_DENIED,
    "You do not have permission to perform this action"
  )
const moduleDisabled = (): Failure =>
  failure(
    ReportErrorCode.HR_REPORT_MODULE_DISABLED,
    "HR reports is not enabled for this organization"
  )
const sourceDisabled = (): Failure =>
  failure(
    ReportErrorCode.HR_REPORT_SOURCE_MODULE_DISABLED,
    "The module this report reads from is not enabled for this organization"
  )
const invalidPeriod = (): Failure =>
  failure(ReportErrorCode.HR_REPORT_INVALID_PERIOD, "The period is not valid")
const periodTooLong = (): Failure =>
  failure(
    ReportErrorCode.HR_REPORT_PERIOD_TOO_LONG,
    "The period is too long for this report"
  )
const toFailure = (outcome: Failure) =>
  fail({ error: outcome.error, msg: outcome.msg })

/** CSV export result: the bounded rows of one report as CSV (D-REP-15). */
export interface ReportExportResult {
  reportKey: ReportKey
  filename: string
  contentType: "text/csv"
  csv: string
  rowCount: number
}

/** Dashboard widget ids this service answers (D-REP-13). */
export type ReportWidgetId =
  | "hr_headcount"
  | "hr_absence"
  | "hr_leave_liability"

const WIDGET_REPORT_KEYS: Record<ReportWidgetId, ReportKey> = {
  hr_headcount: "headcount",
  hr_absence: "absence",
  hr_leave_liability: "leave_liability",
}

/**
 * HR reports service (HR 14, #476, D-REP-1..16).
 *
 * Order of checks on every method: permission first (per-report
 * `read_*`, D-REP-3; payroll cost also the sensitive leg, D-REP-4),
 * then the `hr_reports` gate (reads refuse while off, D-REP-14),
 * then the source-module gate (D-REP-7), then period bounds
 * (D-REP-16). A caller without the key learns nothing about module
 * state. Scope (own / direct-reports / all, D-REP-5) is resolved
 * once and handed to every aggregate port as an employee-id
 * restriction; the live resolver (#464) reads `hr_scope` grants
 * and no scope grant resolves to "own".
 *
 * Data access is ports only (AC4, D-REP-6): the service never
 * queries another module's tables and never calls a
 * permission-checked owning list service for aggregation. Ports are
 * implemented in deps.ts over owning-module repositories. No
 * sensitive fields are selected anywhere (H7); employee names
 * appear only on certificate rows. No money, no journal, no
 * statutory figure (D-REP-11/16, D-HR-26).
 */
export function createReportsService(deps: ReportsServiceDeps) {
  const can = (actorId: string, action: PermissionKey, orgId: string) =>
    deps.permissions.check({ userId: actorId }, action, {
      resourceId: orgId,
      orgId,
    })

  const now = () => deps.clock?.now() ?? new Date()

  const todayFor = async (orgId: string): Promise<string> =>
    dateInTimeZone(now(), await deps.organization.getTimezone(orgId))

  const audit = (
    orgId: string,
    actorId: string,
    action: (typeof REPORT_AUDIT_EVENTS)[keyof typeof REPORT_AUDIT_EVENTS],
    resourceId: string,
    metadata?: Record<string, unknown>
  ) => deps.activityLog.log({ orgId, actorId, action, resourceId, metadata })

  /* ------------------------------------------------------------ gates */

  /**
   * Permission for one report, including the payroll sensitive leg.
   *
   * No `hr_report.sensitive_read` entry is written here or anywhere
   * in #464: payroll-cost figures do not exist until #469, and the
   * catalog probe, export and gated payroll shell disclose none
   * (D-SEC-2). When #469 lands real figures, a successful payroll
   * read/export writes the required entry then, with
   * resourceId = orgId and metadata exactly
   * `{ grant: "read_sensitive:hr-report", surface }` (D-SEC-4;
   * reportKey is not in the metadata allowlist).
   */
  async function assertReportPermission(
    actorId: string,
    orgId: string,
    reportKey: ReportKey
  ): Promise<Outcome<true>> {
    if (!(await can(actorId, reportPermissionKey(reportKey), orgId))) {
      return forbidden()
    }
    if (
      reportKey === "payroll_cost" &&
      !(await can(actorId, P.READ_SENSITIVE, orgId))
    ) {
      return forbidden()
    }
    return { ok: true as const, value: true as const }
  }

  async function assertReportsEnabled(
    orgId: string
  ): Promise<Outcome<true>> {
    const states = await deps.modules.getModuleStates(orgId)
    if (states["hr_reports"] !== "enabled") return moduleDisabled()
    return { ok: true as const, value: true as const }
  }

  /**
   * Source-module gate (D-REP-7): a report whose owning module is
   * off refuses HR_REPORT_SOURCE_MODULE_DISABLED. Payroll cost's
   * source does not exist yet, so it refuses
   * HR_REPORT_SOURCE_UNAVAILABLE after its permission checks
   * (D-REP-1/4) — no salary figures are invented.
   */
  async function assertSourceAvailable(
    orgId: string,
    reportKey: ReportKey
  ): Promise<Outcome<true>> {
    if (reportKey === "payroll_cost") {
      return failure(
        ReportErrorCode.HR_REPORT_SOURCE_UNAVAILABLE,
        "This report is not available yet"
      )
    }
    const states = await deps.modules.getModuleStates(orgId)
    // Primary source plus any additional derivation inputs
    // (absence: hr_attendance + hr_leave, D-REP-10).
    const sources = [
      REPORT_SOURCE_MODULES[reportKey],
      ...(REPORT_ADDITIONAL_SOURCE_MODULES[reportKey] ?? []),
    ]
    if (sources.some((source) => states[source] !== "enabled")) {
      return sourceDisabled()
    }
    return { ok: true as const, value: true as const }
  }

  /** Permission, then hr_reports gate, then source gate. */
  async function assertReportAccess(
    actorId: string,
    orgId: string,
    reportKey: ReportKey
  ): Promise<Outcome<true>> {
    const permission = await assertReportPermission(actorId, orgId, reportKey)
    if (!permission.ok) return permission
    const gate = await assertReportsEnabled(orgId)
    if (!gate.ok) return gate
    return assertSourceAvailable(orgId, reportKey)
  }

  /* ------------------------------------------------------------ scope */

  interface ResolvedScope {
    scope: ReportScope
    employeeId: string | null
    /** null = whole organization; an array restricts to those ids. */
    employeeIds: readonly string[] | null
  }

  async function resolveScope(
    actorId: string,
    orgId: string
  ): Promise<ResolvedScope> {
    const resolved = deps.scope
      ? await deps.scope.resolve(actorId, orgId)
      : { scope: "all" as const, employeeId: null }
    if (resolved.scope === "all") {
      return { scope: "all", employeeId: resolved.employeeId, employeeIds: null }
    }
    if (resolved.employeeId === null) {
      // Narrowed scope with no linked employee: empty, never a leak.
      // The data computes refuse this actor outright (scopeNotFound,
      // D-SEC-10); the empty set still guards the catalog and
      // snapshot-list scope labels, which stay readable.
      return { scope: resolved.scope, employeeId: null, employeeIds: [] }
    }
    if (resolved.scope === "own") {
      return {
        scope: "own",
        employeeId: resolved.employeeId,
        employeeIds: [resolved.employeeId],
      }
    }
    const direct = await deps.employee.findDirectReportIds(
      orgId,
      resolved.employeeId
    )
    return {
      scope: "direct-reports",
      employeeId: resolved.employeeId,
      employeeIds: [resolved.employeeId, ...direct],
    }
  }

  /**
   * Unlinked narrowed actor (D-SEC-10, issue #464): a scope of own
   * or direct-reports with no linked employee row has no visible
   * report, so the data computes answer HR_REPORT_NOT_FOUND rather
   * than an empty aggregate. Export and the dashboard widgets
   * delegate to the same computes and inherit the refusal (a
   * refused export writes no exported audit row). The catalog,
   * snapshot list/capture and the payroll-cost gated shell do not
   * call this and are unchanged.
   */
  const scopeNotFound = (scope: ResolvedScope): Failure | null =>
    scope.scope !== "all" && scope.employeeId === null
      ? failure(ReportErrorCode.HR_REPORT_NOT_FOUND, "Report not found")
      : null

  const filterFor = (
    scope: ResolvedScope,
    query: ReportQuery
  ): ReportEmployeeFilter => ({
    employeeIds: scope.employeeIds,
    departmentId: query.departmentId ?? null,
    branchId: query.branchId ?? null,
  })

  const envelope = (
    reportKey: ReportKey,
    scope: ResolvedScope,
    period: { from: string | null; to: string | null; asOf: string | null },
    query: ReportQuery
  ) => ({
    reportKey,
    scope: scope.scope,
    period,
    filters: {
      departmentId: query.departmentId ?? null,
      branchId: query.branchId ?? null,
    },
    source: {
      module: REPORT_SOURCE_MODULES[reportKey],
      availability: "AVAILABLE" as const,
    },
  })

  /* ---------------------------------------------------------- catalog */

  async function getCatalog(
    actorId: string,
    orgId: string
  ): Promise<Result<ReportCatalogResponse, Code>> {
    if (!(await can(actorId, P.READ, orgId))) return toFailure(forbidden())
    const gate = await assertReportsEnabled(orgId)
    if (!gate.ok) return toFailure(gate)
    const [states, scope] = await Promise.all([
      deps.modules.getModuleStates(orgId),
      resolveScope(actorId, orgId),
    ])
    const reports = await Promise.all(
      REPORT_KEYS.map(async (reportKey) => {
        const sourceModule = REPORT_SOURCE_MODULES[reportKey]
        // Availability names every derivation input, not only the
        // primary source: absence with hr_leave off is
        // SOURCE_MODULE_DISABLED in the catalog exactly as its
        // endpoint refuses (CI fix round 3).
        const sources = [
          sourceModule,
          ...(REPORT_ADDITIONAL_SOURCE_MODULES[reportKey] ?? []),
        ]
        const availability =
          reportKey === "payroll_cost"
            ? ("SOURCE_UNAVAILABLE" as const)
            : sources.every((source) => states[source] === "enabled")
              ? ("AVAILABLE" as const)
              : ("SOURCE_MODULE_DISABLED" as const)
        return {
          reportKey,
          permissionKey: reportPermissionKey(reportKey),
          source: { module: sourceModule, availability },
          requiresSensitive: reportKey === "payroll_cost",
          // Permitted means the caller may open the report: for
          // payroll cost that includes the sensitive leg (D-REP-4),
          // so the hub renders it locked, not as a fetch refusal.
          permitted: (await assertReportPermission(actorId, orgId, reportKey))
            .ok,
        }
      })
    )
    return ok({
      data: { scope: scope.scope, reports },
      msg: "Report catalog retrieved",
    })
  }

  /* -------------------------------------------------------- headcount */

  /**
   * Headcount (D-REP-8): counted statuses ACTIVE / ON_LEAVE /
   * SUSPENDED grouped by department, HR branch and status, with
   * hires/terminations movement inside the optional period.
   *
   * As-of semantics: today (or no asOf) answers live from the
   * employee port. A past month end answers from the latest
   * snapshot version for that month (AC1); when none was captured
   * the answer is HR_REPORT_SNAPSHOT_NOT_FOUND — history is never
   * reconstructed silently from current rows. A past date that is
   * not a month end, and a future asOf, are HR_REPORT_INVALID_PERIOD.
   */
  async function computeHeadcount(
    actorId: string,
    orgId: string,
    query: ReportQuery
  ): Promise<Outcome<HeadcountReportResponse>> {
    const access = await assertReportAccess(actorId, orgId, "headcount")
    if (!access.ok) return access
    const today = await todayFor(orgId)
    const asOf = query.asOf ?? today
    if (!isIsoDate(asOf) || asOf > today) return invalidPeriod()
    const from = query.from ?? null
    const to = query.to ?? (from ? asOf : null)
    if (from !== null && to !== null) {
      const check = checkPeriod("headcount", from, to)
      if (!check.ok) {
        return check.reason === "too_long" ? periodTooLong() : invalidPeriod()
      }
    } else if (to !== null && !isIsoDate(to)) {
      return invalidPeriod()
    }

    const scope = await resolveScope(actorId, orgId)
    const notFound = scopeNotFound(scope)
    if (notFound) return notFound
    const filter = filterFor(scope, query)
    const pastMonthEnd = asOf < today && isMonthEnd(asOf)

    let aggregate
    let answeredFrom: "snapshot" | "live"
    let snapshotId: string | null = null
    let snapshotVersion: number | null = null
    if (pastMonthEnd) {
      const snapshot = await deps.snapshots.findLatestForMonth(
        orgId,
        monthStartOf(asOf)
      )
      if (!snapshot) {
        return failure(
          ReportErrorCode.HR_REPORT_SNAPSHOT_NOT_FOUND,
          "Snapshot not found"
        )
      }
      answeredFrom = "snapshot"
      snapshotId = snapshot.id
      snapshotVersion = snapshot.version
      aggregate = await deps.snapshots.aggregateEntries(orgId, snapshot.id, {
        scope: scope.scope,
        employeeId: scope.employeeId,
        departmentId: filter.departmentId,
        branchId: filter.branchId,
      })
    } else if (asOf < today) {
      return invalidPeriod()
    } else {
      answeredFrom = "live"
      aggregate = await deps.employee.aggregateHeadcount(orgId, filter)
    }

    const movement =
      from !== null && to !== null
        ? await deps.employee.countMovement(orgId, { ...filter, from, to })
        : { hires: 0, terminations: 0 }
    const [departmentNames, branchNames] = await Promise.all([
      deps.orgStructure.findDepartmentNames(
        orgId,
        aggregate.flatMap((row) => (row.departmentId ? [row.departmentId] : []))
      ),
      deps.orgStructure.findBranchNames(
        orgId,
        aggregate.flatMap((row) => (row.branchId ? [row.branchId] : []))
      ),
    ])
    const rows = aggregate
      .map((row) => ({
        departmentId: row.departmentId,
        departmentName: row.departmentId
          ? (departmentNames.get(row.departmentId) ?? null)
          : null,
        branchId: row.branchId,
        branchName: row.branchId
          ? (branchNames.get(row.branchId) ?? null)
          : null,
        status: row.status,
        count: row.count,
      }))
      .sort(
        (a, b) =>
          (a.departmentName ?? "").localeCompare(b.departmentName ?? "") ||
          (a.branchName ?? "").localeCompare(b.branchName ?? "") ||
          a.status.localeCompare(b.status)
      )
    const pagination = normalizePagination(query)
    const page = pageOf(rows, pagination)
    return {
      ok: true as const,
      value: {
        ...envelope(
          "headcount",
          scope,
          { from, to, asOf },
          query
        ),
        reportKey: "headcount" as const,
        summary: {
          total: rows.reduce((sum, row) => sum + row.count, 0),
          hires: movement.hires,
          terminations: movement.terminations,
          netMovement: movement.hires - movement.terminations,
          answeredFrom,
          snapshotId,
          snapshotVersion,
        },
        rows: page.rows,
        pagination: { ...pagination, total: page.total },
      },
    }
  }

  async function getHeadcount(
    actorId: string,
    orgId: string,
    query: ReportQuery
  ): Promise<Result<HeadcountReportResponse, Code>> {
    const outcome = await computeHeadcount(actorId, orgId, query)
    return outcome.ok
      ? ok({ data: outcome.value, msg: "Headcount report retrieved" })
      : toFailure(outcome)
  }

  /* --------------------------------------------------------- turnover */

  /**
   * Turnover (D-REP-9): terminations in the period over average
   * opening/closing counted headcount, exact basis points plus
   * numerator/denominator; null rate on a zero denominator. The
   * default period is the trailing 365 days ending today.
   * Department is the employee's current department (department
   * history is not reconstructed).
   */
  async function computeTurnover(
    actorId: string,
    orgId: string,
    query: ReportQuery
  ): Promise<Outcome<TurnoverReportResponse>> {
    const access = await assertReportAccess(actorId, orgId, "turnover")
    if (!access.ok) return access
    const today = await todayFor(orgId)
    const to = query.to ?? query.asOf ?? today
    const from = query.from ?? addDaysToDate(to, -364)
    const check = checkPeriod("turnover", from, to)
    if (!check.ok) {
      return check.reason === "too_long" ? periodTooLong() : invalidPeriod()
    }
    const scope = await resolveScope(actorId, orgId)
    const notFound = scopeNotFound(scope)
    if (notFound) return notFound
    const aggregate = await deps.employee.aggregateTurnover(orgId, {
      ...filterFor(scope, query),
      from,
      to,
    })
    const departmentNames = await deps.orgStructure.findDepartmentNames(
      orgId,
      aggregate.flatMap((row) => (row.departmentId ? [row.departmentId] : []))
    )
    const rows = aggregate
      .map((row) => ({
        departmentId: row.departmentId,
        departmentName: row.departmentId
          ? (departmentNames.get(row.departmentId) ?? null)
          : null,
        ...turnoverFigures(row),
      }))
      .sort((a, b) =>
        (a.departmentName ?? "").localeCompare(b.departmentName ?? "")
      )
    const summary = turnoverFigures({
      terminations: aggregate.reduce((s, r) => s + r.terminations, 0),
      openingHeadcount: aggregate.reduce((s, r) => s + r.openingHeadcount, 0),
      closingHeadcount: aggregate.reduce((s, r) => s + r.closingHeadcount, 0),
    })
    const pagination = normalizePagination(query)
    const page = pageOf(rows, pagination)
    return {
      ok: true as const,
      value: {
        ...envelope("turnover", scope, { from, to, asOf: query.asOf ?? null }, query),
        reportKey: "turnover" as const,
        summary,
        rows: page.rows,
        pagination: { ...pagination, total: page.total },
      },
    }
  }

  async function getTurnover(
    actorId: string,
    orgId: string,
    query: ReportQuery
  ): Promise<Result<TurnoverReportResponse, Code>> {
    const outcome = await computeTurnover(actorId, orgId, query)
    return outcome.ok
      ? ok({ data: outcome.value, msg: "Turnover report retrieved" })
      : toFailure(outcome)
  }

  /* ---------------------------------------------------------- absence */

  /**
   * Absence/lateness (D-REP-10, derivation in reports.rules.ts).
   * The default period is the current month to date; the period is
   * bounded to 92 days. Attendance and approved leave are read
   * through their owning ports; when either source module is off
   * the report refuses instead of deriving from half its inputs.
   */
  async function computeAbsence(
    actorId: string,
    orgId: string,
    query: ReportQuery
  ): Promise<Outcome<AbsenceReportResponse>> {
    // assertReportAccess gates BOTH absence inputs (hr_attendance
    // + hr_leave via REPORT_ADDITIONAL_SOURCE_MODULES).
    const access = await assertReportAccess(actorId, orgId, "absence")
    if (!access.ok) return access
    const today = await todayFor(orgId)
    const to = query.to ?? query.asOf ?? today
    const from = query.from ?? monthStartOf(to)
    const check = checkPeriod("absence", from, to)
    if (!check.ok) {
      return check.reason === "too_long" ? periodTooLong() : invalidPeriod()
    }
    const scope = await resolveScope(actorId, orgId)
    const notFound = scopeNotFound(scope)
    if (notFound) return notFound
    const filter = { ...filterFor(scope, query), from, to }
    const [inputs, approvedLeave] = await Promise.all([
      deps.attendance.listAbsenceInputs(orgId, filter),
      deps.leave.listApprovedLeave(orgId, filter),
    ])
    const derived = deriveAbsence({ from, to, ...inputs, approvedLeave })
    const departmentNames = await deps.orgStructure.findDepartmentNames(
      orgId,
      derived.rows.flatMap((row) => (row.departmentId ? [row.departmentId] : []))
    )
    const rows = derived.rows.map((row) => ({
      ...row,
      departmentName: row.departmentId
        ? (departmentNames.get(row.departmentId) ?? null)
        : null,
    }))
    const pagination = normalizePagination(query)
    const page = pageOf(rows, pagination)
    return {
      ok: true as const,
      value: {
        ...envelope("absence", scope, { from, to, asOf: query.asOf ?? null }, query),
        reportKey: "absence" as const,
        summary: derived.summary,
        rows: page.rows,
        pagination: { ...pagination, total: page.total },
      },
    }
  }

  async function getAbsence(
    actorId: string,
    orgId: string,
    query: ReportQuery
  ): Promise<Result<AbsenceReportResponse, Code>> {
    const outcome = await computeAbsence(actorId, orgId, query)
    return outcome.ok
      ? ok({ data: outcome.value, msg: "Absence report retrieved" })
      : toFailure(outcome)
  }

  /* -------------------------------------------------- leave liability */

  /**
   * Leave liability (D-REP-11): positive balances only, grouped by
   * leave type and department, exact half-units from the leave
   * ledger (balance semantics reused from the leave module). No
   * money conversion and no journal (D-HR-26). `asOf` cuts the
   * ledger off at that effective date; the default is today.
   */
  async function computeLeaveLiability(
    actorId: string,
    orgId: string,
    query: ReportQuery
  ): Promise<Outcome<LeaveLiabilityReportResponse>> {
    const access = await assertReportAccess(actorId, orgId, "leave_liability")
    if (!access.ok) return access
    const today = await todayFor(orgId)
    const asOf = query.asOf ?? today
    if (!isIsoDate(asOf) || asOf > today) return invalidPeriod()
    if (query.from && query.to) {
      const check = checkPeriod("leave_liability", query.from, query.to)
      if (!check.ok) {
        return check.reason === "too_long" ? periodTooLong() : invalidPeriod()
      }
    }
    const scope = await resolveScope(actorId, orgId)
    const notFound = scopeNotFound(scope)
    if (notFound) return notFound
    const balances = await deps.leave.listBalances(orgId, {
      ...filterFor(scope, query),
      asOf: query.asOf ?? null,
    })
    const grouped = groupLeaveLiability(balances)
    const departmentNames = await deps.orgStructure.findDepartmentNames(
      orgId,
      grouped.rows.flatMap((row) => (row.departmentId ? [row.departmentId] : []))
    )
    const rows = grouped.rows.map((row) => ({
      ...row,
      departmentName: row.departmentId
        ? (departmentNames.get(row.departmentId) ?? null)
        : null,
    }))
    const pagination = normalizePagination(query)
    const page = pageOf(rows, pagination)
    return {
      ok: true as const,
      value: {
        ...envelope(
          "leave_liability",
          scope,
          { from: query.from ?? null, to: query.to ?? null, asOf },
          query
        ),
        reportKey: "leave_liability" as const,
        summary: {
          employeeCount: grouped.employeeCount,
          totalHalfUnits: grouped.totalHalfUnits,
        },
        rows: page.rows,
        pagination: { ...pagination, total: page.total },
      },
    }
  }

  async function getLeaveLiability(
    actorId: string,
    orgId: string,
    query: ReportQuery
  ): Promise<Result<LeaveLiabilityReportResponse, Code>> {
    const outcome = await computeLeaveLiability(actorId, orgId, query)
    return outcome.ok
      ? ok({ data: outcome.value, msg: "Leave liability report retrieved" })
      : toFailure(outcome)
  }

  /* ----------------------------------------------------- payroll cost */

  /**
   * Payroll cost gated shell (D-REP-1/4, AC2): `read_payroll_cost`
   * and `read_sensitive` are checked first — a caller missing
   * either cannot open the report at all — then the hr_reports
   * gate, then HR_REPORT_SOURCE_UNAVAILABLE until payroll (#469)
   * merges. No figures are invented and no payroll code is read.
   */
  async function getPayrollCost(
    actorId: string,
    orgId: string,
    _query: ReportQuery
  ): Promise<Result<PayrollCostReportResponse, Code>> {
    const access = await assertReportAccess(actorId, orgId, "payroll_cost")
    // assertReportAccess always refuses payroll_cost today (source
    // unavailable); the success branch is the future payroll read.
    return toFailure(
      access.ok
        ? failure(
            ReportErrorCode.HR_REPORT_SOURCE_UNAVAILABLE,
            "This report is not available yet"
          )
        : access
    )
  }

  /* ----------------------------------------------------- certificates */

  /**
   * Certificates (D-REP-12): expiring certificates (already expired
   * plus expiring within the window, boundary inclusive in the
   * organization zone — the training rule) and the mandatory-
   * training gap (active employees as denominator), one paginated
   * discriminated row list. Report permission only; no certificate
   * number or other sensitive field.
   */
  async function computeCertificates(
    actorId: string,
    orgId: string,
    query: CertificatesReportQuery
  ): Promise<Outcome<CertificatesReportResponse>> {
    const access = await assertReportAccess(actorId, orgId, "certificates")
    if (!access.ok) return access
    const today = query.asOf ?? (await todayFor(orgId))
    if (!isIsoDate(today)) return invalidPeriod()
    if (query.from && query.to) {
      const check = checkPeriod("certificates", query.from, query.to)
      if (!check.ok) {
        return check.reason === "too_long" ? periodTooLong() : invalidPeriod()
      }
    }
    const withinDays = normalizeWithinDays(query.withinDays)
    const scope = await resolveScope(actorId, orgId)
    const notFound = scopeNotFound(scope)
    if (notFound) return notFound
    const filter = filterFor(scope, query)
    const [counted, active, mandatoryCourses] = await Promise.all([
      deps.employee.listEmployees(orgId, {
        ...filter,
        statuses: countedStatuses(),
      }),
      deps.employee.listEmployees(orgId, { ...filter, statuses: ["ACTIVE"] }),
      deps.training.listMandatoryCourses(orgId),
    ])
    const countedById = new Map(counted.map((e) => [e.id, e]))
    const [expiring, coverage] = await Promise.all([
      deps.training.listExpiringCertificates(orgId, {
        employeeIds: counted.map((e) => e.id),
        expiresOnTo: addDaysToDate(today, withinDays),
      }),
      deps.training.listMandatoryCoverage(orgId, {
        courseIds: mandatoryCourses.map((c) => c.id),
        today,
      }),
    ])
    const covered = new Set(
      coverage.map((pair) => `${pair.employeeId}:${pair.courseId}`)
    )
    const departmentNames = await deps.orgStructure.findDepartmentNames(
      orgId,
      counted.flatMap((e) => (e.departmentId ? [e.departmentId] : []))
    )
    const departmentName = (employeeId: string): string | null => {
      const departmentId = countedById.get(employeeId)?.departmentId
      return departmentId ? (departmentNames.get(departmentId) ?? null) : null
    }

    const expiringRows = expiring
      .filter((row) => countedById.has(row.employeeId))
      .map((row) => ({
        kind: "EXPIRING_CERTIFICATE" as const,
        employeeId: row.employeeId,
        employeeName: countedById.get(row.employeeId)?.name ?? "",
        departmentId: countedById.get(row.employeeId)?.departmentId ?? null,
        departmentName: departmentName(row.employeeId),
        courseId: row.courseId,
        certificateNameEn: row.certificateNameEn,
        certificateNameAr: row.certificateNameAr,
        expiresOn: row.expiresOn,
        daysUntilExpiry: Math.round(
          (Date.parse(`${row.expiresOn}T00:00:00Z`) -
            Date.parse(`${today}T00:00:00Z`)) /
            86_400_000
        ),
      }))
      .sort(
        (a, b) =>
          a.expiresOn.localeCompare(b.expiresOn) ||
          a.employeeName.localeCompare(b.employeeName)
      )
    const gapRows = mandatoryCourses.flatMap((course) =>
      active
        .filter((employee) => !covered.has(`${employee.id}:${course.id}`))
        .map((employee) => ({
          kind: "MANDATORY_GAP" as const,
          employeeId: employee.id,
          employeeName: employee.name,
          departmentId: employee.departmentId,
          departmentName: departmentName(employee.id),
          courseId: course.id,
          courseNameEn: course.nameEn,
          courseNameAr: course.nameAr,
        }))
    )
    const rows = [...expiringRows, ...gapRows]
    const pagination = normalizePagination(query)
    const page = pageOf(rows, pagination)
    return {
      ok: true as const,
      value: {
        ...envelope(
          "certificates",
          scope,
          { from: query.from ?? null, to: query.to ?? null, asOf: today },
          query
        ),
        reportKey: "certificates" as const,
        summary: {
          withinDays,
          expiringCount: expiringRows.filter((r) => r.daysUntilExpiry >= 0)
            .length,
          expiredCount: expiringRows.filter((r) => r.daysUntilExpiry < 0)
            .length,
          mandatoryGapCount: gapRows.length,
          activeEmployeeCount: active.length,
        },
        rows: page.rows,
        pagination: { ...pagination, total: page.total },
      },
    }
  }

  async function getCertificates(
    actorId: string,
    orgId: string,
    query: CertificatesReportQuery
  ): Promise<Result<CertificatesReportResponse, Code>> {
    const outcome = await computeCertificates(actorId, orgId, query)
    return outcome.ok
      ? ok({ data: outcome.value, msg: "Certificates report retrieved" })
      : toFailure(outcome)
  }

  /* -------------------------------------------------------- snapshots */

  const toSnapshotDto = (row: {
    id: string
    month: string
    version: number
    status: string
    entryCount: number
    capturedAt: Date
    createdAt: Date
    updatedAt: Date
  }): ReportSnapshotDto => ({
    id: row.id,
    month: row.month,
    version: row.version,
    status: "CAPTURED",
    entryCount: row.entryCount,
    capturedAt: row.capturedAt.toISOString(),
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  })

  /**
   * Capture a month-end snapshot (D-REP-2): reads the counted
   * employees through the employee port and writes a new version
   * atomically (see the snapshot repository for the concurrent-
   * capture semantics). Capture is organization-wide — scope does
   * not narrow what is frozen; scope narrows snapshot reads. The
   * counted set is the set at capture time, so capture belongs at
   * month end; a late capture of a past month freezes today's set
   * under that month and is named as such in the module PROGRESS.
   */
  async function captureSnapshot(
    actorId: string,
    orgId: string,
    input: CaptureReportSnapshotInput
  ): Promise<Result<CaptureReportSnapshotResponse, Code>> {
    if (!(await can(actorId, P.CREATE, orgId))) return toFailure(forbidden())
    const states = await deps.modules.getModuleStates(orgId)
    if (states["hr_reports"] !== "enabled") {
      return toFailure(
        failure(
          ReportErrorCode.HR_REPORT_SNAPSHOT_MODULE_DISABLED,
          "HR reports is not enabled for this organization"
        )
      )
    }
    if (states["hr_core"] !== "enabled") return toFailure(sourceDisabled())
    const today = await todayFor(orgId)
    if (!isCapturableMonth(input.month, today)) {
      return toFailure(
        failure(
          ReportErrorCode.HR_REPORT_SNAPSHOT_INVALID_MONTH,
          "Choose a valid month to capture"
        )
      )
    }
    const counted = await deps.employee.listEmployees(orgId, {
      employeeIds: null,
      departmentId: null,
      branchId: null,
      statuses: [...HEADCOUNT_COUNTED_STATUSES],
    })
    const { snapshot, created } = await deps.snapshots.capture(orgId, {
      month: input.month,
      entries: counted.map((employee) => ({
        employeeId: employee.id,
        departmentId: employee.departmentId,
        branchId: employee.branchId,
        managerId: employee.managerId,
        status: employee.status as (typeof HEADCOUNT_COUNTED_STATUSES)[number],
      })),
      createdBy: actorId,
      capturedAt: now(),
    })
    if (created) {
      await audit(
        orgId,
        actorId,
        REPORT_AUDIT_EVENTS.SNAPSHOT_CAPTURED,
        snapshot.id,
        {
          month: snapshot.month,
          version: snapshot.version,
          entryCount: snapshot.entryCount,
        }
      )
    }
    return ok({
      data: { snapshot: toSnapshotDto(snapshot) },
      msg: "Snapshot captured",
    })
  }

  async function listSnapshots(
    actorId: string,
    orgId: string,
    query: ReportSnapshotListQuery
  ): Promise<Result<ReportSnapshotListResponse, Code>> {
    if (!(await can(actorId, P.READ, orgId))) return toFailure(forbidden())
    const states = await deps.modules.getModuleStates(orgId)
    if (states["hr_reports"] !== "enabled") {
      return toFailure(
        failure(
          ReportErrorCode.HR_REPORT_SNAPSHOT_MODULE_DISABLED,
          "HR reports is not enabled for this organization"
        )
      )
    }
    const scope = await resolveScope(actorId, orgId)
    const pagination = normalizePagination(query)
    const { rows, total } = await deps.snapshots.listSnapshots(
      orgId,
      pagination
    )
    return ok({
      data: {
        scope: scope.scope,
        snapshots: rows.map(toSnapshotDto),
        pagination: { ...pagination, total },
      },
      msg: "Snapshots retrieved",
    })
  }

  /* ----------------------------------------------------------- export */

  /**
   * CSV export (D-REP-15): `export:hr-report` plus the matching
   * per-report permission (and the payroll sensitive leg), then the
   * same bounded rows as the report endpoint, unpaginated up to the
   * grouped-row bound. No sensitive fields. The activity event
   * carries the report key and row count only.
   */
  async function exportReport(
    actorId: string,
    orgId: string,
    reportKey: ReportKey,
    query: ReportExportQuery
  ): Promise<Result<ReportExportResult, Code>> {
    if (!(await can(actorId, P.EXPORT, orgId))) return toFailure(forbidden())
    const permission = await assertReportPermission(actorId, orgId, reportKey)
    if (!permission.ok) return toFailure(permission)

    // Recompute with the widest page so the export carries every
    // grouped row the report can answer, not one UI page. Grouped
    // reports are bounded by departments/types; certificate rows
    // are bounded by the expiry window plus the mandatory gap set.
    const wide = { ...query, page: 1, pageSize: 100 }
    let headers: string[]
    let rows: (string | number | null)[][]
    const collect = async <T extends { rows: unknown[]; pagination: { total: number } }>(
      compute: (q: typeof wide) => Promise<Outcome<T>>
    ): Promise<Outcome<T["rows"]>> => {
      const first = await compute(wide)
      if (!first.ok) return first
      const all = [...first.value.rows]
      const pages = Math.ceil(first.value.pagination.total / wide.pageSize)
      for (let page = 2; page <= pages; page += 1) {
        const next = await compute({ ...wide, page })
        if (!next.ok) return next
        all.push(...next.value.rows)
      }
      return { ok: true as const, value: all as T["rows"] }
    }

    switch (reportKey) {
      case "headcount": {
        const outcome = await collect((q) => computeHeadcount(actorId, orgId, q))
        if (!outcome.ok) return toFailure(outcome)
        headers = ["department", "branch", "status", "count"]
        rows = outcome.value.map((row) => [
          row.departmentName,
          row.branchName,
          row.status,
          row.count,
        ])
        break
      }
      case "turnover": {
        const outcome = await collect((q) => computeTurnover(actorId, orgId, q))
        if (!outcome.ok) return toFailure(outcome)
        headers = [
          "department",
          "terminations",
          "opening_headcount",
          "closing_headcount",
          "numerator",
          "denominator_half_units",
          "basis_points",
        ]
        rows = outcome.value.map((row) => [
          row.departmentName,
          row.terminations,
          row.openingHeadcount,
          row.closingHeadcount,
          row.numerator,
          row.denominatorHalfUnits,
          row.basisPoints,
        ])
        break
      }
      case "absence": {
        const outcome = await collect((q) => computeAbsence(actorId, orgId, q))
        if (!outcome.ok) return toFailure(outcome)
        headers = [
          "department",
          "expected_employee_days",
          "attended_days",
          "absent_days",
          "approved_leave_days",
          "late_count",
          "late_minutes",
          "absence_basis_points",
        ]
        rows = outcome.value.map((row) => [
          row.departmentName,
          row.expectedEmployeeDays,
          row.attendedDays,
          row.absentDays,
          row.approvedLeaveDays,
          row.lateCount,
          row.lateMinutes,
          row.absenceBasisPoints,
        ])
        break
      }
      case "leave_liability": {
        const outcome = await collect((q) =>
          computeLeaveLiability(actorId, orgId, q)
        )
        if (!outcome.ok) return toFailure(outcome)
        headers = [
          "leave_type",
          "department",
          "employees",
          "balance_half_units",
        ]
        rows = outcome.value.map((row) => [
          row.leaveTypeNameEn,
          row.departmentName,
          row.employeeCount,
          row.balanceHalfUnits,
        ])
        break
      }
      case "certificates": {
        const outcome = await collect((q) =>
          computeCertificates(actorId, orgId, q)
        )
        if (!outcome.ok) return toFailure(outcome)
        headers = [
          "kind",
          "employee",
          "department",
          "certificate_or_course",
          "expires_on",
          "days_until_expiry",
        ]
        rows = outcome.value.map((row) =>
          row.kind === "EXPIRING_CERTIFICATE"
            ? [
                row.kind,
                row.employeeName,
                row.departmentName,
                row.certificateNameEn,
                row.expiresOn,
                row.daysUntilExpiry,
              ]
            : [
                row.kind,
                row.employeeName,
                row.departmentName,
                row.courseNameEn,
                null,
                null,
              ]
        )
        break
      }
      case "payroll_cost": {
        // Permission (including the sensitive leg) already passed;
        // the gated shell refuses before any figure exists.
        const gate = await assertReportsEnabled(orgId)
        if (!gate.ok) return toFailure(gate)
        return toFailure(
          failure(
            ReportErrorCode.HR_REPORT_SOURCE_UNAVAILABLE,
            "This report is not available yet"
          )
        )
      }
    }

    await audit(orgId, actorId, REPORT_AUDIT_EVENTS.EXPORTED, orgId, {
      reportKey,
      rowCount: rows.length,
    })
    return ok({
      data: {
        reportKey,
        filename: `hr-report-${reportKey}.csv`,
        contentType: "text/csv" as const,
        csv: toCsv(headers, rows),
        rowCount: rows.length,
      },
      msg: "Report exported",
    })
  }

  /* ---------------------------------------------------------- widgets */

  /**
   * Dashboard widget data (D-REP-13): delegates to the same report
   * computations, so permission, source gate and scope behave
   * exactly as the report endpoints. The `data` shapes are fixed by
   * the web stage and returned exactly:
   * - hr_headcount {total, hires, terminations, netMovement, asOf}
   * - hr_absence {absentDays, expectedEmployeeDays,
   *   absenceBasisPoints, lateCount, from, to}
   * - hr_leave_liability {employeeCount, totalHalfUnits}
   * Scope narrowing rides beside the data as `scope: "partial"`
   * (the dashboard handler/service put it on the envelope), so
   * partial data never reads as a whole-organization total. A
   * source module that is off fails with
   * HR_REPORT_SOURCE_MODULE_DISABLED — distinct from a real zero
   * (AC3). The absence widget clamps a longer dashboard range to
   * the last 92 days (D-REP-10 bound) and names the window it
   * answered in from/to; the headcount movement window clamps to
   * the last 366 days (D-REP-16).
   */
  async function getWidgetData(
    actorId: string,
    orgId: string,
    widgetId: ReportWidgetId,
    period: { from: string; to: string; today: string }
  ): Promise<
    Result<
      { scope: "organization" | "partial"; data: Record<string, unknown> },
      Code
    >
  > {
    const baseQuery: ReportQuery = { page: 1, pageSize: 100 }
    const envelopeScope = (scope: ReportScope) =>
      scope === "all" ? ("organization" as const) : ("partial" as const)
    if (widgetId === "hr_headcount") {
      const from =
        period.from > addDaysToDate(period.to, -365)
          ? period.from
          : addDaysToDate(period.to, -365)
      const outcome = await computeHeadcount(actorId, orgId, {
        ...baseQuery,
        from,
        to: period.to,
        asOf: period.today,
      })
      if (!outcome.ok) return toFailure(outcome)
      const { summary, scope } = outcome.value
      return ok({
        data: {
          scope: envelopeScope(scope),
          data: {
            total: summary.total,
            hires: summary.hires,
            terminations: summary.terminations,
            netMovement: summary.netMovement,
            asOf: period.today,
          },
        },
        msg: "Widget data retrieved",
      })
    }
    if (widgetId === "hr_absence") {
      const from =
        period.from > addDaysToDate(period.to, -91)
          ? period.from
          : addDaysToDate(period.to, -91)
      const outcome = await computeAbsence(actorId, orgId, {
        ...baseQuery,
        from,
        to: period.to,
      })
      if (!outcome.ok) return toFailure(outcome)
      const { summary, scope } = outcome.value
      return ok({
        data: {
          scope: envelopeScope(scope),
          data: {
            absentDays: summary.absentDays,
            expectedEmployeeDays: summary.expectedEmployeeDays,
            absenceBasisPoints: summary.absenceBasisPoints,
            lateCount: summary.lateCount,
            from,
            to: period.to,
          },
        },
        msg: "Widget data retrieved",
      })
    }
    const outcome = await computeLeaveLiability(actorId, orgId, {
      ...baseQuery,
      asOf: period.today,
    })
    if (!outcome.ok) return toFailure(outcome)
    const { summary, scope } = outcome.value
    return ok({
      data: {
        scope: envelopeScope(scope),
        data: {
          employeeCount: summary.employeeCount,
          totalHalfUnits: summary.totalHalfUnits,
        },
      },
      msg: "Widget data retrieved",
    })
  }

  return {
    getCatalog,
    getHeadcount,
    getTurnover,
    getAbsence,
    getLeaveLiability,
    getPayrollCost,
    getCertificates,
    captureSnapshot,
    listSnapshots,
    exportReport,
    getWidgetData,
  }
}
