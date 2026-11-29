import type { PlatformRouteAccess } from "../platform-auth/platform-auth.permissions.js"

/** Route permission declarations for the registry viewer (A3-01, PA-R7). */
export const PLATFORM_REGISTRY_ROUTE_ACCESS: Record<
  string,
  PlatformRouteAccess
> = {
  "GET /platform-registry": "read:platform-permission-catalog",
} as const
