import { createFileRoute, useNavigate } from "@tanstack/react-router"

import { SettlementsPage } from "@/features/onboarding-module"

export const Route = createFileRoute("/organization/$orgId/hr/settlements/")({
  component: SettlementsPageRoute,
})

function SettlementsPageRoute() {
  const { orgId } = Route.useParams()
  const navigate = useNavigate()

  return (
    <SettlementsPage
      orgId={orgId}
      onViewSettlement={(settlementId) =>
        navigate({
          to: "/organization/$orgId/hr/settlements/$settlementId",
          params: { orgId, settlementId },
        })
      }
    />
  )
}
