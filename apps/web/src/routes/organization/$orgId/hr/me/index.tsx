import { createFileRoute, useNavigate } from "@tanstack/react-router"

import { SelfServicePage } from "@/features/self-service-module"

export const Route = createFileRoute("/organization/$orgId/hr/me/")({
  component: SelfServicePageRoute,
})

function SelfServicePageRoute() {
  const { orgId } = Route.useParams()
  const navigate = useNavigate()

  return (
    <SelfServicePage
      orgId={orgId}
      onViewChangeRequest={(profileChangeRequestId) =>
        navigate({
          to: "/organization/$orgId/hr/me/profile-change-requests/$profileChangeRequestId",
          params: { orgId, profileChangeRequestId },
        })
      }
      onViewInExpenses={() =>
        navigate({
          to: "/organization/$orgId/hr/expenses",
          params: { orgId },
        })
      }
    />
  )
}
