import { createFileRoute, useNavigate } from "@tanstack/react-router"

import { PositionDetails } from "@/features/org-structure-module"

export const Route = createFileRoute(
  "/organization/$orgId/hr/positions/$positionId",
)({
  component: PositionDetailsPage,
})

function PositionDetailsPage() {
  const { orgId, positionId } = Route.useParams()
  const navigate = useNavigate()

  return (
    <PositionDetails
      orgId={orgId}
      positionId={positionId}
      onBack={() =>
        navigate({ to: "/organization/$orgId/hr/positions", params: { orgId } })
      }
    />
  )
}
