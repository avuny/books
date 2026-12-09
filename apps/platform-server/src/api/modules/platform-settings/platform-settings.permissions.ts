import type { PlatformRouteAccess } from "../platform-auth/platform-auth.permissions.js"

/**
 * Route permission declarations for platform settings (#1088). Reading the defaults and changing
 * them are separate actions, so a support role can see what a new organization will get without
 * being able to change it.
 */
export const PLATFORM_SETTINGS_ROUTE_ACCESS: Record<string, PlatformRouteAccess> =
  {
    "GET /platform-settings/new-org-defaults": "read:platform-settings",
    "PUT /platform-settings/new-org-defaults": "update:platform-settings",
  } as const
