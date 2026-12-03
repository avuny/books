import { createFileRoute, useNavigate } from "@tanstack/react-router"

import { LeadDetails } from "@/features/lead-module"
import { ActivityTimeline } from "@/features/activity-module"

export const Route = createFileRoute("/organization/$orgId/crm/leads/$leadId")({
  component: LeadDetailsPage,
})

function LeadDetailsPage() {
  const { orgId, leadId } = Route.useParams()
  const navigate = useNavigate()

  return (
    <div className="flex flex-col gap-6">
      <LeadDetails
        orgId={orgId}
        leadId={leadId}
        onBack={() =>
          navigate({ to: "/organization/$orgId/crm/leads", params: { orgId } })
        }
        onViewCustomer={(partyId) =>
          navigate({
            to: "/organization/$orgId/customers/$partyId",
            params: { orgId, partyId },
          })
        }
        onViewCampaign={(campaignId) =>
          navigate({
            to: "/organization/$orgId/crm/campaigns/$campaignId",
            params: { orgId, campaignId },
          })
        }
      />
      <ActivityTimeline orgId={orgId} parent={{ kind: "lead", id: leadId }} />
    </div>
  )
}
