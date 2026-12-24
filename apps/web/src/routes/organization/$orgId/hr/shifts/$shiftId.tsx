import { createFileRoute, useNavigate } from "@tanstack/react-router"

import { ShiftDetails } from "@/features/attendance-module"

export const Route = createFileRoute("/organization/$orgId/hr/shifts/$shiftId")(
  {
    component: ShiftDetailsPage,
  }
)

function ShiftDetailsPage() {
  const { orgId, shiftId } = Route.useParams()
  const navigate = useNavigate()

  return (
    <ShiftDetails
      orgId={orgId}
      shiftId={shiftId}
      onBack={() =>
        navigate({ to: "/organization/$orgId/hr/shifts", params: { orgId } })
      }
    />
  )
}
