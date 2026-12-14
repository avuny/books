export const DashboardErrorCode = {
  DASHBOARD_WIDGET_NOT_FOUND: "DASHBOARD_WIDGET_NOT_FOUND",
  /** The widget's product module is not `enabled` for the organization (snapshot state). */
  DASHBOARD_MODULE_NOT_ENABLED: "DASHBOARD_MODULE_NOT_ENABLED",
  DASHBOARD_INVALID_RANGE: "DASHBOARD_INVALID_RANGE",
} as const
export type DashboardErrorCode =
  (typeof DashboardErrorCode)[keyof typeof DashboardErrorCode]
