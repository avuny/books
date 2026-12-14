import { createFileRoute, useNavigate } from "@tanstack/react-router"

import { CampaignList } from "@/features/campaign-module"

export const Route = createFileRoute("/organization/$orgId/crm/campaigns/")({
  component: CampaignsPage,
})

function CampaignsPage() {
  const { orgId } = Route.useParams()
  const navigate = useNavigate()

  return (
    <CampaignList
      orgId={orgId}
      onViewCampaign={(campaignId) =>
        navigate({
          to: "/organization/$orgId/crm/campaigns/$campaignId",
          params: { orgId, campaignId },
        })
      }
    />
  )
}
