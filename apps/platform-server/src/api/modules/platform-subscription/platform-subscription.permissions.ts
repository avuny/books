import type { PlatformRouteAccess } from "../platform-auth/platform-auth.permissions.js"

/** Route permission declarations for the subscriptions screen (A4-04, PA-R7). */
export const PLATFORM_SUBSCRIPTION_ROUTE_ACCESS: Record<
  string,
  PlatformRouteAccess
> = {
  "GET /platform-subscriptions": "read:platform-subscription",
  // A7-01c: the CSV is a copy of the list, so it needs the key the list needs.
  "GET /platform-subscriptions-export": "read:platform-subscription",
  "POST /platform-subscriptions/{subscriptionId}/cancel":
    "cancel:platform-subscription",
  "POST /platform-subscriptions/{subscriptionId}/resume":
    "resume:platform-subscription",
  "POST /platform-subscriptions/{subscriptionId}/change":
    "change:platform-subscription",
} as const
