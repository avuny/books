import { createFileRoute, useNavigate } from "@tanstack/react-router"

import { GoalsPage } from "@/features/performance-module"

export const Route = createFileRoute("/organization/$orgId/hr/goals/")({
  component: GoalsPageRoute,
})

function GoalsPageRoute() {
  const { orgId } = Route.useParams()
  const navigate = useNavigate()

  return (
    <GoalsPage
      orgId={orgId}
      onViewGoal={(goalId) =>
        navigate({
          to: "/organization/$orgId/hr/goals/$goalId",
          params: { orgId, goalId },
        })
      }
    />
  )
}
