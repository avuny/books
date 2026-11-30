/** Dashboard widget ids (SPEC section 4). One id per widget, stable in URLs and the OpenAPI enum. */
export declare const DASHBOARD_WIDGET_IDS: readonly ["income", "expenses", "net_profit", "cash_on_hand", "sales", "purchases", "main_chart", "receivables", "payables", "cash_breakdown", "attention", "stock_snapshot", "stock_value", "recent_activity"];
export type DashboardWidgetId = (typeof DASHBOARD_WIDGET_IDS)[number];
/** Every widget response says how much of the organization it covers (SPEC 5.1 rule 8). v1 only returns "organization". */
export declare const DASHBOARD_SCOPES: readonly ["organization", "partial"];
export type DashboardScope = (typeof DASHBOARD_SCOPES)[number];
export declare const DASHBOARD_WIDGET_SIZES: readonly ["kpi", "wide", "half", "third"];
export type DashboardWidgetSize = (typeof DASHBOARD_WIDGET_SIZES)[number];
export declare const DASHBOARD_RANGE_PRESETS: readonly ["this_month", "last_month", "this_quarter", "this_year", "last_12_months", "custom"];
export type DashboardRangePreset = (typeof DASHBOARD_RANGE_PRESETS)[number];
/** A custom range may cover at most this many months (SPEC 6.4). */
export declare const DASHBOARD_CUSTOM_RANGE_MAX_MONTHS = 24;
//# sourceMappingURL=constants.d.ts.map