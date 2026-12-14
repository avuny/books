/** Dashboard widget ids (SPEC section 4). One id per widget, stable in URLs and the OpenAPI enum. */
export const DASHBOARD_WIDGET_IDS = [
  "income",
  "expenses",
  "net_profit",
  "cash_on_hand",
  "sales",
  "purchases",
  "main_chart",
  "receivables",
  "payables",
  "cash_breakdown",
  "attention",
  "stock_snapshot",
  "stock_value",
  "recent_activity",
  "hr_headcount",
  "hr_absence",
  "hr_leave_liability",
] as const
export type DashboardWidgetId = (typeof DASHBOARD_WIDGET_IDS)[number]

/** Every widget response says how much of the organization it covers (SPEC 5.1 rule 8). v1 only returns "organization". */
export const DASHBOARD_SCOPES = ["organization", "partial"] as const
export type DashboardScope = (typeof DASHBOARD_SCOPES)[number]

export const DASHBOARD_WIDGET_SIZES = ["kpi", "wide", "half", "third"] as const
export type DashboardWidgetSize = (typeof DASHBOARD_WIDGET_SIZES)[number]

export const DASHBOARD_RANGE_PRESETS = [
  "this_month",
  "last_month",
  "this_quarter",
  "this_year",
  "last_12_months",
  "custom",
] as const
export type DashboardRangePreset = (typeof DASHBOARD_RANGE_PRESETS)[number]

/** A custom range may cover at most this many months (SPEC 6.4). */
export const DASHBOARD_CUSTOM_RANGE_MAX_MONTHS = 24
