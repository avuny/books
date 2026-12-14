import { createFileRoute, useNavigate } from "@tanstack/react-router"

import { PositionList } from "@/features/org-structure-module"

export const Route = createFileRoute("/organization/$orgId/hr/positions/")({
  component: PositionsPage,
})

function PositionsPage() {
  const { orgId } = Route.useParams()
  const navigate = useNavigate()

  return (
    <PositionList
      orgId={orgId}
      onViewPosition={(positionId) =>
        navigate({
          to: "/organization/$orgId/hr/positions/$positionId",
          params: { orgId, positionId },
        })
      }
    />
  )
}
