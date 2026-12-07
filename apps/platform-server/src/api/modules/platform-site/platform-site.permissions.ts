import type { PlatformRouteAccess } from "../platform-auth/platform-auth.permissions.js"

/**
 * Route permission declarations for landing content (A8-01c, landing spec 6).
 *
 * Reads and edits are separated by the resource's own actions rather than by route shape: publishing
 * and rollback (`publish:platform-site`) belong to A8-03 and are not declared here yet.
 */
export const PLATFORM_SITE_ROUTE_ACCESS: Record<string, PlatformRouteAccess> = {
  "GET /platform-site/pages": "read:platform-site",
  "POST /platform-site/pages": "update:platform-site",
  "GET /platform-site/pages/{pageId}": "read:platform-site",
  "PATCH /platform-site/pages/{pageId}": "update:platform-site",
  "POST /platform-site/pages/{pageId}/blocks": "update:platform-site",
  "PATCH /platform-site/pages/{pageId}/blocks/{blockId}":
    "update:platform-site",
  "DELETE /platform-site/pages/{pageId}/blocks/{blockId}":
    "update:platform-site",
  "PUT /platform-site/pages/{pageId}/blocks/order": "update:platform-site",
  "GET /platform-site/settings": "read:platform-site",
  "PUT /platform-site/settings/{key}": "update:platform-site",
  "GET /platform-site/matrix": "read:platform-site",
  "PUT /platform-site/matrix": "update:platform-site",
} as const
