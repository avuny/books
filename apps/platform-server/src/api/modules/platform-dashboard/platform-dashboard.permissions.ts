import type { PlatformRouteAccess } from "../platform-auth/platform-auth.permissions.js"

/** Route permission declarations for the dashboard (A7-01, PA-R7). */
export const PLATFORM_DASHBOARD_ROUTE_ACCESS: Record<
  string,
  PlatformRouteAccess
> = {
  "GET /platform-dashboard": "read:platform-dashboard",
} as const
