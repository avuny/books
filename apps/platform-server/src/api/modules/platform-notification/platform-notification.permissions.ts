import type { PlatformRouteAccess } from "../platform-auth/platform-auth.permissions.js"

/** Route permission declarations for templates and the notification log (A6-03, PA-R7). */
export const PLATFORM_NOTIFICATION_ROUTE_ACCESS: Record<
  string,
  PlatformRouteAccess
> = {
  "GET /platform-templates": "read:platform-template",
  "PUT /platform-templates/{templateKey}/{locale}": "update:platform-template",
  "POST /platform-templates/{templateKey}/{locale}/preview":
    "read:platform-template",
  "POST /platform-templates/{templateKey}/{locale}/test":
    "update:platform-template",
  "GET /platform-notification-log": "read:platform-template",
} as const
