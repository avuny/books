import type { PlatformRouteAccess } from "../platform-auth/platform-auth.permissions.js"

/** Route permission declarations for the organization screens (A4-01, PA-R7). */
export const PLATFORM_ORGANIZATION_ROUTE_ACCESS: Record<
  string,
  PlatformRouteAccess
> = {
  "GET /platform-organizations": "read:platform-organization",
  "GET /platform-organizations/{orgId}": "read:platform-organization",
} as const
