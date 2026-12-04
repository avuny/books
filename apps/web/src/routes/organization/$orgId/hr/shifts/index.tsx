import { createFileRoute, useNavigate } from "@tanstack/react-router"

import { ShiftList } from "@/features/attendance-module"

export const Route = createFileRoute("/organization/$orgId/hr/shifts/")({
  component: ShiftsPage,
})

function ShiftsPage() {
  const { orgId } = Route.useParams()
  const navigate = useNavigate()

  return (
    <ShiftList
      orgId={orgId}
      onViewShift={(shiftId) =>
        navigate({
          to: "/organization/$orgId/hr/shifts/$shiftId",
          params: { orgId, shiftId },
        })
      }
    />
  )
}
