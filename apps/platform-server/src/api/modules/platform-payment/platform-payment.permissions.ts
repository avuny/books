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
  "POST /platform-payments/{paymentId}/refund": "refund:platform-payment",
  "GET /platform-invoices": "read:platform-payment",
  "POST /platform-invoices/{invoiceId}/void": "void_invoice:platform-payment",
  "GET /platform-billing-export": "read:platform-payment",
  "GET /platform-billing-metrics": "read:platform-payment",
  "GET /platform-legal-details": "read:platform-payment-provider",
  "PUT /platform-legal-details": "update:platform-payment-provider",
  "GET /platform-bank-details": "read:platform-payment-provider",
  "PUT /platform-bank-details": "update:platform-payment-provider",
  "GET /platform-provider-events": "read:platform-payment-provider",
  "POST /platform-provider-events/{eventId}/replay":
    "replay:platform-provider-event",
} as const
