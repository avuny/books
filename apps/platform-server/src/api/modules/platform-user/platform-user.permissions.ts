import type { PlatformRouteAccess } from "../platform-auth/platform-auth.permissions.js"

/** Route permission declarations for the tenant user screens (A4-03, PA-R7). */
export const PLATFORM_USER_ROUTE_ACCESS: Record<string, PlatformRouteAccess> = {
  "GET /platform-users": "read:platform-user",
  "GET /platform-users/{userId}": "read:platform-user",
  "POST /platform-users/{userId}/disable": "disable:platform-user",
  "POST /platform-users/{userId}/enable": "disable:platform-user",
  "POST /platform-users/{userId}/revoke-sessions":
    "revoke_sessions:platform-user",
} as const
