import { z } from "@avuny/zod"
import {
  CERTIFICATE_REPORT_ROW_KINDS,
  HEADCOUNT_COUNTED_STATUSES,
  HEADCOUNT_SOURCES,
  REPORT_ABSENCE_MAX_PERIOD_DAYS,
  REPORT_AVAILABILITY_STATUSES,
  REPORT_CERTIFICATES_WITHIN_DAYS_DEFAULT,
  REPORT_CERTIFICATES_WITHIN_DAYS_MAX,
  REPORT_CERTIFICATES_WITHIN_DAYS_MIN,
  REPORT_DEFAULT_PAGE,
  REPORT_DEFAULT_PAGE_SIZE,
  REPORT_KEYS,
  REPORT_MAX_PAGE_SIZE,
  REPORT_MAX_PERIOD_DAYS,
  REPORT_SCOPES,
  REPORT_SNAPSHOT_ENTRY_STATUSES,
  REPORT_SNAPSHOT_STATUSES,
} from "./constants.js"

/*
 * HR reports contracts (HR 14, #476, D-REP-1..16).
 *
 * Endpoint inventory (server/web stages implement exactly these):
 *   GET  /organizations/{orgId}/hr/reports/catalog
 *   GET  /organizations/{orgId}/hr/reports/headcount
 *   GET  /organizations/{orgId}/hr/reports/turnover
 *   GET  /organizations/{orgId}/hr/reports/absence
 *   GET  /organizations/{orgId}/hr/reports/leave-liability
 *   GET  /organizations/{orgId}/hr/reports/payroll-cost
 *   GET  /organizations/{orgId}/hr/reports/certificates
 *   POST /organizations/{orgId}/hr/reports/snapshots/capture
 *   GET  /organizations/{orgId}/hr/reports/snapshots
 *   GET  /organizations/{orgId}/hr/reports/export/{reportKey} (CSV)
 *
 * Exact representations, never floats:
 * - counts are nonnegative integers;
 * - leave days are `halfUnits` integers (exact days = halfUnits / 2),
 *   the leave ledger's own unit (D-REP-11); no day float, no money;
 * - turnover/absence rates are `basisPoints` (10000 = 100%), nullable
 *   when the denominator is zero — never a fabricated zero percent
 *   (D-REP-9) — with the exact numerator/denominator beside them;
 * - money, when payroll lands, is `amountMinor` as an exact integer
 *   string per currency, never converted (SPEC R2). In v1 the
 *   payroll-cost endpoint refuses HR_REPORT_SOURCE_UNAVAILABLE after
 *   its permission checks and returns no figures (D-REP-1/4).
 * No sensitive fields anywhere: no national id, birth date, bank data,
 * compensation, payslip, offer, review or disciplinary data (H7).
 * Employee names appear only on certificate rows, where the row is
 * about that employee's certificate/gap; aggregates carry counts and
 * department/branch labels only. Branch means the HR work unit
 * (hr_branches), explicitly not an operational branch (OD-3).
 */

/* ---------- enums & primitives ---------- */

export const ReportKeySchema = z.enum(REPORT_KEYS)
export const ReportAvailabilitySchema = z.enum(REPORT_AVAILABILITY_STATUSES)
export const ReportScopeSchema = z.enum(REPORT_SCOPES)
export const HeadcountCountedStatusSchema = z.enum(HEADCOUNT_COUNTED_STATUSES)
export const HeadcountSourceSchema = z.enum(HEADCOUNT_SOURCES)
export const ReportSnapshotStatusSchema = z.enum(REPORT_SNAPSHOT_STATUSES)
export const ReportSnapshotEntryStatusSchema = z.enum(
  REPORT_SNAPSHOT_ENTRY_STATUSES
)
export const CertificateReportRowKindSchema = z.enum(
  CERTIFICATE_REPORT_ROW_KINDS
)

const isIsoDate = (s: string): boolean => {
  const d = new Date(`${s}T00:00:00Z`)
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s
}

const IsoDateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, { message: "Date must be YYYY-MM-DD" })
  .refine(isIsoDate, { message: "Date must be a valid date" })

const IsoDateTimeSchema = z.string().datetime({ offset: true })

const UuidSchema = z.string().uuid()

/** Exact nonnegative count. */
const CountSchema = z.number().int().min(0)

/** Exact leave days in half-day units (days = halfUnits / 2). */
const HalfUnitsSchema = z.number().int().min(0)

/** Exact rate in basis points; null when the denominator is zero. */
const BasisPointsSchema = z.number().int().min(0).nullable()

/** Exact money minor units as an integer string (payroll, future). */
const AmountMinorSchema = z.string().regex(/^\d+$/, {
  message: "Amount must be an exact minor-unit integer string",
})

const CurrencySchema = z.string().regex(/^[A-Z]{3}$/, {
  message: "Currency must be an ISO 4217 code",
})

/* ---------- shared query / envelope ---------- */

/**
 * Common bounded query (D-REP-16): period from/to and/or as-of date in
 * the organization time zone, department and HR-branch (work unit)
 * filters, offset pagination. Period length is enforced by the
 * service (366 days, absence 92) as HR_REPORT_PERIOD_TOO_LONG so the
 * bound can differ per report; from > to is HR_REPORT_INVALID_PERIOD.
 */
export const ReportQuerySchema = z.object({
  from: IsoDateSchema.optional(),
  to: IsoDateSchema.optional(),
  asOf: IsoDateSchema.optional(),
  departmentId: UuidSchema.optional(),
  branchId: UuidSchema.optional(),
  page: z.coerce.number().int().min(1).default(REPORT_DEFAULT_PAGE),
  pageSize: z.coerce
    .number()
    .int()
    .min(1)
    .max(REPORT_MAX_PAGE_SIZE)
    .default(REPORT_DEFAULT_PAGE_SIZE),
})
export type ReportQuery = z.infer<typeof ReportQuerySchema>

/** Certificates query: the common query plus the expiry window. */
export const CertificatesReportQuerySchema = ReportQuerySchema.extend({
  withinDays: z.coerce
    .number()
    .int()
    .min(REPORT_CERTIFICATES_WITHIN_DAYS_MIN)
    .max(REPORT_CERTIFICATES_WITHIN_DAYS_MAX)
    .default(REPORT_CERTIFICATES_WITHIN_DAYS_DEFAULT),
})
export type CertificatesReportQuery = z.infer<
  typeof CertificatesReportQuerySchema
>

export const ReportPeriodSchema = z.object({
  from: IsoDateSchema.nullable(),
  to: IsoDateSchema.nullable(),
  asOf: IsoDateSchema.nullable(),
})
export type ReportPeriod = z.infer<typeof ReportPeriodSchema>

export const ReportFiltersSchema = z.object({
  departmentId: UuidSchema.nullable(),
  branchId: UuidSchema.nullable(),
})
export type ReportFilters = z.infer<typeof ReportFiltersSchema>

export const ReportSourceSchema = z.object({
  /** Owning product module key the report reads through (D-REP-6). */
  module: z.string().min(1),
  availability: ReportAvailabilitySchema,
})
export type ReportSource = z.infer<typeof ReportSourceSchema>

export const ReportPaginationSchema = z.object({
  page: z.number().int().min(1),
  pageSize: z.number().int().min(1).max(REPORT_MAX_PAGE_SIZE),
  total: CountSchema,
})
export type ReportPagination = z.infer<typeof ReportPaginationSchema>

const reportEnvelope = <K extends (typeof REPORT_KEYS)[number]>(
  reportKey: K
) => ({
  reportKey: z.literal(reportKey),
  scope: ReportScopeSchema,
  period: ReportPeriodSchema,
  filters: ReportFiltersSchema,
  source: ReportSourceSchema,
})

/* ---------- catalog ---------- */

export const ReportCatalogEntrySchema = z.object({
  reportKey: ReportKeySchema,
  /** Per-report permission key the caller needs (D-REP-3). */
  permissionKey: z.string().min(1),
  source: ReportSourceSchema,
  /** True only for payroll_cost: the sensitive leg (D-REP-4). */
  requiresSensitive: z.boolean(),
  /** Whether the caller holds the per-report permission. */
  permitted: z.boolean(),
})
export type ReportCatalogEntry = z.infer<typeof ReportCatalogEntrySchema>

export const ReportCatalogResponseSchema = z.object({
  scope: ReportScopeSchema,
  reports: z.array(ReportCatalogEntrySchema),
})
export type ReportCatalogResponse = z.infer<
  typeof ReportCatalogResponseSchema
>

/* ---------- headcount ---------- */

export const HeadcountRowSchema = z.object({
  departmentId: UuidSchema.nullable(),
  departmentName: z.string().nullable(),
  branchId: UuidSchema.nullable(),
  branchName: z.string().nullable(),
  status: HeadcountCountedStatusSchema,
  count: CountSchema,
})
export type HeadcountRow = z.infer<typeof HeadcountRowSchema>

export const HeadcountReportResponseSchema = z.object({
  ...reportEnvelope("headcount"),
  summary: z.object({
    total: CountSchema,
    /** Movement inside the period (D-REP-8); zero without a period. */
    hires: CountSchema,
    terminations: CountSchema,
    netMovement: z.number().int(),
    /** AC1: a past month end answers from its snapshot (D-REP-2). */
    answeredFrom: HeadcountSourceSchema,
    snapshotId: UuidSchema.nullable(),
    snapshotVersion: z.number().int().min(1).nullable(),
  }),
  rows: z.array(HeadcountRowSchema),
  pagination: ReportPaginationSchema,
})
export type HeadcountReportResponse = z.infer<
  typeof HeadcountReportResponseSchema
>

/* ---------- turnover ---------- */

/**
 * Turnover (D-REP-9): terminations in period over average opening/
 * closing counted headcount. The average can be a half, so the exact
 * denominator travels as `denominatorHalfUnits` = opening + closing
 * (average = denominatorHalfUnits / 2) beside `numerator` =
 * terminations; basisPoints is null when the denominator is zero.
 */
const TurnoverFiguresSchema = z.object({
  terminations: CountSchema,
  openingHeadcount: CountSchema,
  closingHeadcount: CountSchema,
  numerator: CountSchema,
  denominatorHalfUnits: CountSchema,
  basisPoints: BasisPointsSchema,
})

export const TurnoverRowSchema = TurnoverFiguresSchema.extend({
  departmentId: UuidSchema.nullable(),
  departmentName: z.string().nullable(),
})
export type TurnoverRow = z.infer<typeof TurnoverRowSchema>

export const TurnoverReportResponseSchema = z.object({
  ...reportEnvelope("turnover"),
  summary: TurnoverFiguresSchema,
  rows: z.array(TurnoverRowSchema),
  pagination: ReportPaginationSchema,
})
export type TurnoverReportResponse = z.infer<
  typeof TurnoverReportResponseSchema
>

/* ---------- absence ---------- */

/**
 * Absence/lateness (D-REP-10): expected employee-days come from shift
 * assignments on shift working days excluding active-calendar
 * holidays; a day is absent with no attendance record and no approved
 * leave covering it; approved-leave days are reported separately;
 * lateness aggregates late_minutes > 0. Period bounded to
 * REPORT_ABSENCE_MAX_PERIOD_DAYS days.
 */
const AbsenceFiguresSchema = z.object({
  expectedEmployeeDays: CountSchema,
  attendedDays: CountSchema,
  absentDays: CountSchema,
  approvedLeaveDays: CountSchema,
  lateCount: CountSchema,
  lateMinutes: CountSchema,
  absenceNumerator: CountSchema,
  absenceDenominator: CountSchema,
  absenceBasisPoints: BasisPointsSchema,
})

export const AbsenceRowSchema = AbsenceFiguresSchema.extend({
  departmentId: UuidSchema.nullable(),
  departmentName: z.string().nullable(),
})
export type AbsenceRow = z.infer<typeof AbsenceRowSchema>

export const AbsenceReportResponseSchema = z.object({
  ...reportEnvelope("absence"),
  summary: AbsenceFiguresSchema,
  rows: z.array(AbsenceRowSchema),
  pagination: ReportPaginationSchema,
})
export type AbsenceReportResponse = z.infer<
  typeof AbsenceReportResponseSchema
>

/* ---------- leave liability ---------- */

/**
 * Leave liability (D-REP-11): positive leave balances only, grouped
 * by leave type and department, exact halfUnits from the leave
 * ledger. No money conversion and no journal (D-HR-26).
 */
export const LeaveLiabilityRowSchema = z.object({
  leaveTypeId: UuidSchema,
  leaveTypeNameEn: z.string().nullable(),
  leaveTypeNameAr: z.string().nullable(),
  departmentId: UuidSchema.nullable(),
  departmentName: z.string().nullable(),
  employeeCount: CountSchema,
  balanceHalfUnits: HalfUnitsSchema,
})
export type LeaveLiabilityRow = z.infer<typeof LeaveLiabilityRowSchema>

export const LeaveLiabilityReportResponseSchema = z.object({
  ...reportEnvelope("leave_liability"),
  summary: z.object({
    employeeCount: CountSchema,
    totalHalfUnits: HalfUnitsSchema,
  }),
  rows: z.array(LeaveLiabilityRowSchema),
  pagination: ReportPaginationSchema,
})
export type LeaveLiabilityReportResponse = z.infer<
  typeof LeaveLiabilityReportResponseSchema
>

/* ---------- payroll cost (gated shell until #469) ---------- */

/**
 * Payroll cost by department and period, per currency, never
 * converted (SPEC R2). Defined now so the permission gate (AC2,
 * D-REP-4) and the future shape are fixed; in v1 the endpoint checks
 * read_payroll_cost + read_sensitive first, then refuses
 * HR_REPORT_SOURCE_UNAVAILABLE and returns no figures.
 */
export const PayrollCostRowSchema = z.object({
  departmentId: UuidSchema.nullable(),
  departmentName: z.string().nullable(),
  currency: CurrencySchema,
  employeeCount: CountSchema,
  amountMinor: AmountMinorSchema,
})
export type PayrollCostRow = z.infer<typeof PayrollCostRowSchema>

export const PayrollCostReportResponseSchema = z.object({
  ...reportEnvelope("payroll_cost"),
  summary: z.object({
    totals: z.array(
      z.object({
        currency: CurrencySchema,
        employeeCount: CountSchema,
        amountMinor: AmountMinorSchema,
      })
    ),
  }),
  rows: z.array(PayrollCostRowSchema),
  pagination: ReportPaginationSchema,
})
export type PayrollCostReportResponse = z.infer<
  typeof PayrollCostReportResponseSchema
>

/* ---------- certificates ---------- */

/**
 * Certificates (D-REP-12): expiring certificates use the training
 * module's organization-timezone boundary rule; the mandatory gap
 * uses active employees as the denominator. One paginated row list,
 * discriminated by `kind`. No certificate number (detail-only in
 * training) and no other sensitive field.
 */
export const CertificateReportRowSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("EXPIRING_CERTIFICATE"),
    employeeId: UuidSchema,
    employeeName: z.string(),
    departmentId: UuidSchema.nullable(),
    departmentName: z.string().nullable(),
    courseId: UuidSchema.nullable(),
    certificateNameEn: z.string().nullable(),
    certificateNameAr: z.string().nullable(),
    expiresOn: IsoDateSchema,
    daysUntilExpiry: z.number().int(),
  }),
  z.object({
    kind: z.literal("MANDATORY_GAP"),
    employeeId: UuidSchema,
    employeeName: z.string(),
    departmentId: UuidSchema.nullable(),
    departmentName: z.string().nullable(),
    courseId: UuidSchema,
    courseNameEn: z.string().nullable(),
    courseNameAr: z.string().nullable(),
  }),
])
export type CertificateReportRow = z.infer<
  typeof CertificateReportRowSchema
>

export const CertificatesReportResponseSchema = z.object({
  ...reportEnvelope("certificates"),
  summary: z.object({
    withinDays: z
      .number()
      .int()
      .min(REPORT_CERTIFICATES_WITHIN_DAYS_MIN)
      .max(REPORT_CERTIFICATES_WITHIN_DAYS_MAX),
    expiringCount: CountSchema,
    expiredCount: CountSchema,
    mandatoryGapCount: CountSchema,
    activeEmployeeCount: CountSchema,
  }),
  rows: z.array(CertificateReportRowSchema),
  pagination: ReportPaginationSchema,
})
export type CertificatesReportResponse = z.infer<
  typeof CertificatesReportResponseSchema
>

/* ---------- snapshots ---------- */

/**
 * Capture body (D-REP-2): the month to capture as its first day
 * (YYYY-MM-01) in the organization time zone. Capture is manual and
 * idempotent per version: re-capturing a month writes the next
 * version; past month-end headcount reads the latest version, so
 * later employee changes never rewrite it (AC1).
 */
export const CaptureReportSnapshotSchema = z.object({
  month: IsoDateSchema.refine((s) => s.endsWith("-01"), {
    message: "Month must be the first day of a month (YYYY-MM-01)",
  }),
})
export type CaptureReportSnapshotInput = z.infer<
  typeof CaptureReportSnapshotSchema
>

export const ReportSnapshotDtoSchema = z.object({
  id: UuidSchema,
  month: IsoDateSchema,
  version: z.number().int().min(1),
  status: ReportSnapshotStatusSchema,
  entryCount: CountSchema,
  capturedAt: IsoDateTimeSchema,
  createdAt: IsoDateTimeSchema,
  updatedAt: IsoDateTimeSchema,
})
export type ReportSnapshotDto = z.infer<typeof ReportSnapshotDtoSchema>

export const CaptureReportSnapshotResponseSchema = z.object({
  snapshot: ReportSnapshotDtoSchema,
})
export type CaptureReportSnapshotResponse = z.infer<
  typeof CaptureReportSnapshotResponseSchema
>

export const ReportSnapshotListQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(REPORT_DEFAULT_PAGE),
  pageSize: z.coerce
    .number()
    .int()
    .min(1)
    .max(REPORT_MAX_PAGE_SIZE)
    .default(REPORT_DEFAULT_PAGE_SIZE),
})
export type ReportSnapshotListQuery = z.infer<
  typeof ReportSnapshotListQuerySchema
>

export const ReportSnapshotListResponseSchema = z.object({
  scope: ReportScopeSchema,
  snapshots: z.array(ReportSnapshotDtoSchema),
  pagination: ReportPaginationSchema,
})
export type ReportSnapshotListResponse = z.infer<
  typeof ReportSnapshotListResponseSchema
>

/* ---------- export ---------- */

/**
 * Export (D-REP-15): GET .../export/{reportKey} returns CSV of the
 * same bounded rows as the report endpoint — explicit
 * export:hr-report plus the matching per-report permission, no
 * sensitive fields, activity event hr_report.exported. The CSV body
 * itself has no JSON schema; the param/query shapes are fixed here.
 */
export const ReportExportParamSchema = z.object({
  reportKey: ReportKeySchema,
})
export type ReportExportParam = z.infer<typeof ReportExportParamSchema>

export const ReportExportQuerySchema = CertificatesReportQuerySchema
export type ReportExportQuery = z.infer<typeof ReportExportQuerySchema>

/** Bounds re-exported for route/service documentation (D-REP-16). */
export const REPORT_PERIOD_BOUNDS = {
  maxPeriodDays: REPORT_MAX_PERIOD_DAYS,
  absenceMaxPeriodDays: REPORT_ABSENCE_MAX_PERIOD_DAYS,
} as const
