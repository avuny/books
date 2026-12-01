import type { PlatformRouteAccess } from "../platform-auth/platform-auth.permissions.js"

/** Route permission declarations for the plan configurator (A2-02, PA-R7). */
export const PLATFORM_PLAN_ROUTE_ACCESS: Record<string, PlatformRouteAccess> = {
  "GET /platform-catalog": "read:platform-catalog",
  "PUT /platform-catalog/modules/{moduleKey}": "update:platform-catalog",
  "GET /platform-plans": "read:platform-plan",
  "GET /platform-plans/pricing-preview": "read:platform-plan",
  "GET /platform-plans/{planId}": "read:platform-plan",
  "PATCH /platform-plans/{planId}/draft": "update:platform-plan",
  "GET /platform-plans/{planId}/draft/impact": "read:platform-plan",
  "POST /platform-plans/{planId}/draft/validate": "update:platform-plan",
  "POST /platform-plans/{planId}/publish": "publish:platform-plan",
  "POST /platform-plans/{planId}/rollback": "publish:platform-plan",
} as const
