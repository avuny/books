import type { PlatformRouteAccess } from "../platform-auth/platform-auth.permissions.js"

/**
 * Route permission declarations for the back-office tax view (#1266, slice S1, PA-R7).
 *
 * Read only by design: the tenant API owns every tax write, and the statutory sign-off stays the
 * tenant permission `signoff:tax-code`, which the tax module documents as never held by a bot.
 */
export const PLATFORM_TAX_ROUTE_ACCESS: Record<string, PlatformRouteAccess> = {
  "GET /platform-tax/organizations/{orgId}/codes": "read:platform-tax",
  "GET /platform-tax/organizations/{orgId}/codes/{codeId}/rates":
    "read:platform-tax",
} as const
