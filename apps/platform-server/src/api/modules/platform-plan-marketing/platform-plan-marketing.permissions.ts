import type { PlatformRouteAccess } from "../platform-auth/platform-auth.permissions.js"

/**
 * Route permission declarations for plan marketing (landing spec 6).
 *
 * Marketing text sits on a plan version, but it is its own resource: a catalog manager may write it
 * without the plan publishing keys, and a viewer reads it. Both routes work on the plan's draft, so
 * nothing here can change what a published snapshot renders.
 */
export const PLATFORM_PLAN_MARKETING_ROUTE_ACCESS: Record<
  string,
  PlatformRouteAccess
> = {
  "GET /platform-plan-marketing/{planId}": "read:platform-plan-marketing",
  "PUT /platform-plan-marketing/{planId}": "update:platform-plan-marketing",
} as const
