import type { PlatformRouteAccess } from "../platform-auth/platform-auth.permissions.js"

/** Route permission declarations for payment review (A5-02, PA-R7). */
export const PLATFORM_PAYMENT_ROUTE_ACCESS: Record<
  string,
  PlatformRouteAccess
> = {
  "GET /platform-payments": "read:platform-payment",
  "POST /platform-payments/{paymentId}/confirm":
    "confirm_manual:platform-payment",
  "POST /platform-payments/{paymentId}/reject":
    "confirm_manual:platform-payment",
} as const
