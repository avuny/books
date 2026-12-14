import { createFileRoute, useNavigate } from "@tanstack/react-router"

import { LeavePage } from "@/features/leave-module"

export const Route = createFileRoute("/organization/$orgId/hr/leave/")({
  component: LeavePageRoute,
})

function LeavePageRoute() {
  const { orgId } = Route.useParams()
  const navigate = useNavigate()

  return (
    <LeavePage
      orgId={orgId}
      onViewRequest={(leaveRequestId) =>
        navigate({
          to: "/organization/$orgId/hr/leave/$leaveRequestId",
          params: { orgId, leaveRequestId },
        })
      }
    />
  )
}
