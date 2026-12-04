import { createFileRoute, useNavigate } from "@tanstack/react-router"

import { LeaveRequestDetails } from "@/features/leave-module"

export const Route = createFileRoute(
  "/organization/$orgId/hr/leave/$leaveRequestId",
)({
  component: LeaveRequestDetailsPage,
})

function LeaveRequestDetailsPage() {
  const { orgId, leaveRequestId } = Route.useParams()
  const navigate = useNavigate()

  return (
    <LeaveRequestDetails
      orgId={orgId}
      leaveRequestId={leaveRequestId}
      onBack={() =>
        navigate({ to: "/organization/$orgId/hr/leave", params: { orgId } })
      }
    />
  )
}
