import { createFileRoute } from "@tanstack/react-router"

import { Gateways } from "@/features/payment-provider-module"

export const Route = createFileRoute("/_authed/gateways/")({
  component: Gateways,
})
