import { createFileRoute } from "@tanstack/react-router"

import { Payments } from "@/features/platform-payment-module"

export const Route = createFileRoute("/_authed/payments/")({
  component: Payments,
})
