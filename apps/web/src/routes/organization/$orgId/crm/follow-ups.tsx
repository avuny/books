import { createFileRoute, useNavigate } from "@tanstack/react-router"

import { FollowUps } from "@/features/activity-module"

export const Route = createFileRoute("/organization/$orgId/crm/follow-ups")({
  component: FollowUpsPage,
})

function FollowUpsPage() {
  const { orgId } = Route.useParams()
  const navigate = useNavigate()

  return (
    <FollowUps
      orgId={orgId}
      onViewLead={(leadId) =>
        navigate({
          to: "/organization/$orgId/crm/leads/$leadId",
          params: { orgId, leadId },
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
