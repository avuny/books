import type { PlatformRouteAccess } from "../platform-auth/platform-auth.permissions.js"

/** Route permission declarations for the scheduled jobs screens (A6-04, PA-R7). */
export const PLATFORM_JOB_ROUTE_ACCESS: Record<string, PlatformRouteAccess> = {
  "GET /platform-jobs": "read:platform-job",
  "PATCH /platform-jobs/{jobKey}": "update:platform-job",
  "POST /platform-jobs/{jobKey}/run": "run:platform-job",
  "GET /platform-jobs/{jobKey}/runs": "read:platform-job",
} as const
