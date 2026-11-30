import { createFileRoute, useNavigate } from "@tanstack/react-router"

import { OpportunityDetails } from "@/features/opportunity-module"
import { ActivityTimeline } from "@/features/activity-module"

export const Route = createFileRoute(
  "/organization/$orgId/crm/opportunities/$opportunityId"
)({
  component: OpportunityDetailsPage,
})

function OpportunityDetailsPage() {
  const { orgId, opportunityId } = Route.useParams()
  const navigate = useNavigate()

  return (
    <div className="flex flex-col gap-6">
      <OpportunityDetails
        orgId={orgId}
        opportunityId={opportunityId}
        onBack={() =>
          navigate({
            to: "/organization/$orgId/crm/opportunities",
            params: { orgId },
          })
        }
        onViewParty={(partyId) =>
          navigate({
            to: "/organization/$orgId/customers/$partyId",
            params: { orgId, partyId },
          })
        }
      />
      <ActivityTimeline
        orgId={orgId}
        parent={{ kind: "opportunity", id: opportunityId }}
      />
    </div>
  )
}
