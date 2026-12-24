import { createFileRoute } from "@tanstack/react-router"

import { AssemblyReports } from "@/features/assembly-order-module"

export const Route = createFileRoute(
  "/organization/$orgId/assembly-orders/reports/"
)({
  component: AssemblyReportsRoute,
})

function AssemblyReportsRoute() {
  const { orgId } = Route.useParams()
  return <AssemblyReports orgId={orgId} />
}
