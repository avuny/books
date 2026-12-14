import { createFileRoute, useNavigate } from "@tanstack/react-router"

import { HolidayDetails } from "@/features/attendance-module"

export const Route = createFileRoute(
  "/organization/$orgId/hr/holidays/$holidayId",
)({
  component: HolidayDetailsPage,
})

function HolidayDetailsPage() {
  const { orgId, holidayId } = Route.useParams()
  const navigate = useNavigate()

  return (
    <HolidayDetails
      orgId={orgId}
      holidayId={holidayId}
      onBack={() =>
        navigate({ to: "/organization/$orgId/hr/holidays", params: { orgId } })
      }
    />
  )
}
