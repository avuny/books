import { createFileRoute, useNavigate } from "@tanstack/react-router"

import { GoalDetails } from "@/features/performance-module"

export const Route = createFileRoute(
  "/organization/$orgId/hr/goals/$goalId",
)({
  component: GoalDetailsRoute,
})

function GoalDetailsRoute() {
  const { orgId, goalId } = Route.useParams()
  const navigate = useNavigate()

  return (
    <GoalDetails
      orgId={orgId}
      goalId={goalId}
      onBack={() =>
        navigate({ to: "/organization/$orgId/hr/goals", params: { orgId } })
      }
    />
  )
}
