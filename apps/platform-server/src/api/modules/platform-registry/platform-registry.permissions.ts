import type { PlatformRouteAccess } from "../platform-auth/platform-auth.permissions.js"

/** Route permission declarations for the registry viewer (A3-01, PA-R7). */
export const PLATFORM_REGISTRY_ROUTE_ACCESS: Record<
  string,
  PlatformRouteAccess
> = {
  "GET /platform-registry": "read:platform-permission-catalog",
  "GET /platform-sidebar-overrides": "read:platform-permission-catalog",
  "PUT /platform-sidebar-overrides": "update:platform-permission-catalog",
  "DELETE /platform-sidebar-overrides/{kind}/{name}":
    "update:platform-permission-catalog",
} as const
