import { createFileRoute, useNavigate } from "@tanstack/react-router"

import { FinalSettlementDetails } from "@/features/onboarding-module"

export const Route = createFileRoute(
  "/organization/$orgId/hr/settlements/$settlementId"
)({
  component: SettlementDetailsRoute,
})

function SettlementDetailsRoute() {
  const { orgId, settlementId } = Route.useParams()
  const navigate = useNavigate()

  return (
    <FinalSettlementDetails
      orgId={orgId}
      settlementId={settlementId}
      onBack={() =>
        navigate({
          to: "/organization/$orgId/hr/settlements",
          params: { orgId },
        })
      }
    />
  )
}
