import { createFileRoute, useNavigate } from "@tanstack/react-router"

import {
  OpportunityButton,
  OpportunityList,
} from "@/features/opportunity-module"

export const Route = createFileRoute("/organization/$orgId/crm/opportunities/")(
  {
    component: OpportunitiesPage,
  }
)

function OpportunitiesPage() {
  const { orgId } = Route.useParams()
  const navigate = useNavigate()

  return (
    <OpportunityList
      orgId={orgId}
      onViewOpportunity={(opportunityId) =>
        navigate({
          to: "/organization/$orgId/crm/opportunities/$opportunityId",
          params: { orgId, opportunityId },
        })
      }
      onViewPipeline={() =>
        navigate({
          to: "/organization/$orgId/crm/pipeline",
          params: { orgId },
        })
      }
      createAction={<OpportunityButton orgId={orgId} />}
    />
  )
}
