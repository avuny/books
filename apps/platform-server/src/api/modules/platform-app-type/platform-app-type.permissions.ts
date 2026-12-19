import type { PlatformRouteAccess } from "../platform-auth/platform-auth.permissions.js"

/** Route permission declarations for app types (#1772, PA-R7). */
export const PLATFORM_APP_TYPE_ROUTE_ACCESS: Record<
  string,
  PlatformRouteAccess
> = {
  "GET /platform-app-types": "read:platform-app-type",
  "POST /platform-app-types": "create:platform-app-type",
  "PATCH /platform-app-types/{appTypeId}": "update:platform-app-type",
  "PUT /platform-organizations/{orgId}/app-type": "update:platform-app-type",
} as const
