import { createFileRoute } from "@tanstack/react-router"

import { PlansList } from "@/features/platform-plan-module"

export const Route = createFileRoute("/_authed/plans/")({
  component: PlansList,
})
