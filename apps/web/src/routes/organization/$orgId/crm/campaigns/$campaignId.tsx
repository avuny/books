import { createFileRoute, useNavigate } from "@tanstack/react-router"

import { CampaignDetails } from "@/features/campaign-module"

export const Route = createFileRoute(
  "/organization/$orgId/crm/campaigns/$campaignId"
)({
  component: CampaignDetailsPage,
})

function CampaignDetailsPage() {
  const { orgId, campaignId } = Route.useParams()
  const navigate = useNavigate()

  return (
    <CampaignDetails
      orgId={orgId}
      campaignId={campaignId}
      onBack={() =>
        navigate({
          to: "/organization/$orgId/crm/campaigns",
          params: { orgId },
        })
      }
    />
  )
}
