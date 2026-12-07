import type { PlatformRouteAccess } from "../platform-auth/platform-auth.permissions.js"

/** Route permission declarations for the audit log viewer (A7-01, PA-R7). */
export const PLATFORM_AUDIT_ROUTE_ACCESS: Record<string, PlatformRouteAccess> =
  {
    "GET /platform-audit": "read:platform-audit",
    "GET /platform-audit-export": "export:platform-audit",
  } as const
