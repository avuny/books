import { createFileRoute, useNavigate } from "@tanstack/react-router"

import { ProfileChangeRequestDetail } from "@/features/self-service-module"

export const Route = createFileRoute(
  "/organization/$orgId/hr/me/profile-change-requests/$profileChangeRequestId",
)({
  component: ProfileChangeRequestDetailPage,
})

function ProfileChangeRequestDetailPage() {
  const { orgId, profileChangeRequestId } = Route.useParams()
  const navigate = useNavigate()

  return (
    <ProfileChangeRequestDetail
      orgId={orgId}
      profileChangeRequestId={profileChangeRequestId}
      onBack={() =>
        navigate({ to: "/organization/$orgId/hr/me", params: { orgId } })
      }
    />
  )
}
