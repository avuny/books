export const dashboardErrorsHttpMap = {
  ROLE_PERMISSION_DENIED: {
    statusCode: 403,
    responseMessage: "You do not have permission to perform this action",
  },
  DASHBOARD_WIDGET_NOT_FOUND: {
    statusCode: 404,
    responseMessage: "Dashboard widget not found",
  },
  DASHBOARD_MODULE_NOT_ENABLED: {
    statusCode: 403,
    responseMessage: "This dashboard widget needs a module that is not enabled",
  },
  DASHBOARD_INVALID_RANGE: {
    statusCode: 422,
    responseMessage: "The date range is not valid",
  },
} as const
