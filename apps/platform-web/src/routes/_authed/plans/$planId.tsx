import { createFileRoute, useNavigate } from "@tanstack/react-router"

import { PlanEditor } from "@/features/platform-plan-module"

export const Route = createFileRoute("/_authed/plans/$planId")({
  component: PlanRoute,
})

function PlanRoute() {
  const { planId } = Route.useParams()
  const navigate = useNavigate()
  return (
    <PlanEditor planId={planId} onBack={() => navigate({ to: "/plans" })} />
  )
}
