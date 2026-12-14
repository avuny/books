import type { PlatformRouteAccess } from "../platform-auth/platform-auth.permissions.js"

/** Route permission declarations for the payment gateways screen (A5-04, PA-R7). */
export const PAYMENT_PROVIDER_ROUTE_ACCESS: Record<
  string,
  PlatformRouteAccess
> = {
  "GET /payment-providers": "read:platform-payment-provider",
  "POST /payment-providers": "update:platform-payment-provider",
  "PATCH /payment-providers/{providerId}": "update:platform-payment-provider",
} as const
