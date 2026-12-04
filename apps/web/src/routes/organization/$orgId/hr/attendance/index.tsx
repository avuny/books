import { createFileRoute, useNavigate } from "@tanstack/react-router"

import { AttendanceList } from "@/features/attendance-module"

export const Route = createFileRoute("/organization/$orgId/hr/attendance/")({
  component: AttendancePage,
})

function AttendancePage() {
  const { orgId } = Route.useParams()
  const navigate = useNavigate()

  return (
    <AttendanceList
      orgId={orgId}
      onViewRecord={(recordId) =>
        navigate({
          to: "/organization/$orgId/hr/attendance/$recordId",
          params: { orgId, recordId },
        })
      }
    />
  )
}
