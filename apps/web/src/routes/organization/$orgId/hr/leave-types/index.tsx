import { createFileRoute } from "@tanstack/react-router"

import { LeaveTypeList } from "@/features/leave-module"

export const Route = createFileRoute("/organization/$orgId/hr/leave-types/")({
  component: LeaveTypesPage,
})

function LeaveTypesPage() {
  const { orgId } = Route.useParams()

  return <LeaveTypeList orgId={orgId} />
}
