import { createFileRoute, useNavigate } from "@tanstack/react-router"

import { PipelineBoard } from "@/features/opportunity-module"

export const Route = createFileRoute("/organization/$orgId/crm/pipeline")({
  component: PipelinePage,
})

function PipelinePage() {
  const { orgId } = Route.useParams()
  const navigate = useNavigate()

  return (
    <PipelineBoard
      orgId={orgId}
      onBack={() =>
        navigate({
          to: "/organization/$orgId/crm/opportunities",
          params: { orgId },
        })
      }
      onViewOpportunity={(opportunityId) =>
        navigate({
          to: "/organization/$orgId/crm/opportunities/$opportunityId",
          params: { orgId, opportunityId },
        })
      }
    />
  )
}
