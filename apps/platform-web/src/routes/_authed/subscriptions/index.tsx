import { createFileRoute } from "@tanstack/react-router"

import { Subscriptions } from "@/features/platform-subscription-module"

export const Route = createFileRoute("/_authed/subscriptions/")({
  component: Subscriptions,
})
