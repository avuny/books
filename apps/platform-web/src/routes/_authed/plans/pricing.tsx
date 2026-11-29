import { createFileRoute } from "@tanstack/react-router"

import { PricingPreview } from "@/features/platform-plan-module"

export const Route = createFileRoute("/_authed/plans/pricing")({
  component: PricingPreview,
})
