import { createFileRoute, useNavigate } from "@tanstack/react-router"

import { AttendanceRecordDetails } from "@/features/attendance-module"

export const Route = createFileRoute(
  "/organization/$orgId/hr/attendance/$recordId"
)({
  component: AttendanceRecordDetailsPage,
})

function AttendanceRecordDetailsPage() {
  const { orgId, recordId } = Route.useParams()
  const navigate = useNavigate()

  return (
    <AttendanceRecordDetails
      orgId={orgId}
      recordId={recordId}
      onBack={() =>
        navigate({
          to: "/organization/$orgId/hr/attendance",
          params: { orgId },
        })
      }
    />
  )
}
