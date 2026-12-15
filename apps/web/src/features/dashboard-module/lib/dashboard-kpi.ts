import { z } from "@avuny/zod"

const minor = z.string().regex(/^-?\d+$/)
const bp = z.string().regex(/^-?\d+$/)

/** The shape every compared KPI widget shares. A value that does not parse is an error, never 0. */
export const KpiDataSchema = z.object({
  currency: z.string().length(3),
  value: minor,
  previous: minor.nullable(),
  changeBp: bp.nullable(),
  from: z.string().optional(),
  to: z.string().optional(),
  asOf: z.string().optional(),
  marginBp: bp.nullable().optional(),
  basis: z.enum(["net", "gross"]).optional(),
  otherCurrencyCount: z.number().int().nonnegative().optional(),
})
export type KpiData = z.infer<typeof KpiDataSchema>

export const KPI_WIDGET_IDS = [
  "income",
  "expenses",
  "net_profit",
  "cash_on_hand",
  "sales",
  "purchases",
  "stock_value",
] as const
export type KpiWidgetId = (typeof KPI_WIDGET_IDS)[number]

export const isKpiWidget = (id: string): id is KpiWidgetId =>
  (KPI_WIDGET_IDS as readonly string[]).includes(id)

export function parseKpi(data: unknown): KpiData | null {
  const r = KpiDataSchema.safeParse(data)
  return r.success ? r.data : null
}

/** Up for income-like numbers is good, up for expenses and purchases is the opposite. */
export const HIGHER_IS_WORSE: ReadonlySet<string> = new Set([
  "expenses",
  "purchases",
  "stock_value",
])

export function changeTone(
  id: string,
  changeBp: string | null
): "good" | "bad" | "neutral" {
  if (changeBp === null) return "neutral"
  const v = BigInt(changeBp)
  if (v === 0n) return "neutral"
  const up = v > 0n
  return up === !HIGHER_IS_WORSE.has(id) ? "good" : "bad"
}

/**
 * HR KPI widgets (D-REP-13, #476): KPI-sized in the contracts
 * registry but not money KPIs — their data has no currency, so
 * they render through HrKpiCard, never parseKpi. Keeping them out
 * of KPI_WIDGET_IDS is deliberate.
 */
export const HR_KPI_WIDGET_IDS = [
  "hr_headcount",
  "hr_absence",
  "hr_leave_liability",
] as const
export type HrKpiWidgetId = (typeof HR_KPI_WIDGET_IDS)[number]

export const isHrKpiWidget = (id: string): id is HrKpiWidgetId =>
  (HR_KPI_WIDGET_IDS as readonly string[]).includes(id)
