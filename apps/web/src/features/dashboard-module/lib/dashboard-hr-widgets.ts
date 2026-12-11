import { z } from "@avuny/zod"

const count = z.number().int().nonnegative()

/**
 * HR KPI widget data (D-REP-13): hr_headcount, hr_absence and
 * hr_leave_liability, product hr_reports, access plain
 * read:hr-report plus the matching per-report key (contracts R1).
 * The server dashboard handler stage must return exactly these
 * `data` shapes; the envelope `scope` ("organization" | "partial")
 * carries scope narrowing, so partial data never reads as a
 * whole-organization total. Malformed data is an error, never
 * zero (AC3); a real zero parses and renders as zero. No money
 * widget: leave liability is exact half-units (days = /2).
 */
export const HrHeadcountWidgetDataSchema = z.object({
  total: count,
  hires: count,
  terminations: count,
  netMovement: z.number().int(),
  asOf: z.string().nullable(),
})
export type HrHeadcountWidgetData = z.infer<
  typeof HrHeadcountWidgetDataSchema
>

export const HrAbsenceWidgetDataSchema = z.object({
  absentDays: count,
  expectedEmployeeDays: count,
  absenceBasisPoints: z.number().int().nonnegative().nullable(),
  lateCount: count,
  from: z.string().nullable(),
  to: z.string().nullable(),
})
export type HrAbsenceWidgetData = z.infer<typeof HrAbsenceWidgetDataSchema>

export const HrLeaveLiabilityWidgetDataSchema = z.object({
  employeeCount: count,
  totalHalfUnits: count,
})
export type HrLeaveLiabilityWidgetData = z.infer<
  typeof HrLeaveLiabilityWidgetDataSchema
>

export const HR_WIDGET_DATA_SCHEMAS = {
  hr_headcount: HrHeadcountWidgetDataSchema,
  hr_absence: HrAbsenceWidgetDataSchema,
  hr_leave_liability: HrLeaveLiabilityWidgetDataSchema,
} as const

/** Exact days from half-units for display (5 -> "2.5", 4 -> "2"). */
export function formatHrHalfUnits(halfUnits: number): string {
  const whole = Math.trunc(halfUnits / 2)
  return halfUnits % 2 === 0 ? String(whole) : `${whole}.5`
}

/** Percent from basis points; null (zero denominator) is an em dash. */
export function formatHrBasisPoints(
  basisPoints: number | null,
): string {
  if (basisPoints === null) return "—"
  const whole = Math.trunc(basisPoints / 100)
  const fraction = String(Math.abs(basisPoints % 100)).padStart(2, "0")
  return `${whole}.${fraction}%`
}
