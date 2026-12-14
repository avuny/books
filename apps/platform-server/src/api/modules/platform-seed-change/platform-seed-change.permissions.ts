import type { PlatformRouteAccess } from "../platform-auth/platform-auth.permissions.js"

/** Route permission declarations for seed change requests (A3-03, PA-R7). */
export const PLATFORM_SEED_CHANGE_ROUTE_ACCESS: Record<
  string,
  PlatformRouteAccess
> = {
  "GET /platform-role-defaults": "read:platform-permission-catalog",
  "GET /platform-seed-changes": "read:platform-permission-catalog",
  "POST /platform-seed-changes": "update:platform-permission-catalog",
  "POST /platform-seed-changes/{id}/export":
    "update:platform-permission-catalog",
  "POST /platform-seed-changes/{id}/close":
    "update:platform-permission-catalog",
} as const
