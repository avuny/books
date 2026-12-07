import type { PlatformRouteAccess } from "../platform-auth/platform-auth.permissions.js"

/**
 * Public landing read routes (A8-03 step 3).
 *
 * These are unauthenticated by design: the landing build and the public site read the published
 * snapshot, and there is no admin behind them. The inventory rule is that every route declares its
 * access level, so they are declared here as `public` rather than quietly exempted, which keeps the
 * exception visible in review.
 *
 * What makes that safe: they read only the row with status `published`, so draft content is not
 * reachable, they are GET-only, and the CORS middleware on this path admits the landing origin only.
 */
export const PLATFORM_SITE_PUBLIC_ROUTE_ACCESS: Record<string, PlatformRouteAccess> = {
  "GET /public/site/version": "public",
  "GET /public/site/{locale}": "public",
  "GET /public/plans": "public",
} as const
