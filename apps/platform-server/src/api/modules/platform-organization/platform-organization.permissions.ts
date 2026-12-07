import type { PlatformRouteAccess } from "../platform-auth/platform-auth.permissions.js"

/** Route permission declarations for the organization screens (A4-01, PA-R7). */
export const PLATFORM_ORGANIZATION_ROUTE_ACCESS: Record<
  string,
  PlatformRouteAccess
> = {
  "GET /platform-organizations": "read:platform-organization",
  "GET /platform-organizations/{orgId}": "read:platform-organization",
  "POST /platform-organizations/{orgId}/assign-plan":
    "assign_plan:platform-organization",
  "POST /platform-organizations/{orgId}/extend-trial":
    "extend_trial:platform-organization",
  "POST /platform-organizations/{orgId}/overrides":
    "override:platform-organization",
  "POST /platform-organizations/{orgId}/overrides/remove":
    "override:platform-organization",
  "POST /platform-organizations/{orgId}/suspend":
    "suspend:platform-organization",
  "POST /platform-organizations/{orgId}/unsuspend":
    "suspend:platform-organization",
} as const
