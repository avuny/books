import { createFileRoute, useNavigate } from "@tanstack/react-router"

import { HolidayList } from "@/features/attendance-module"

export const Route = createFileRoute("/organization/$orgId/hr/holidays/")({
  component: HolidaysPage,
})

function HolidaysPage() {
  const { orgId } = Route.useParams()
  const navigate = useNavigate()

  return (
    <HolidayList
      orgId={orgId}
      onViewHoliday={(holidayId) =>
        navigate({
          to: "/organization/$orgId/hr/holidays/$holidayId",
          params: { orgId, holidayId },
        })
      }
    />
  )
}
