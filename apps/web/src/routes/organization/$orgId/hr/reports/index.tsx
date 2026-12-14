import { createFileRoute } from "@tanstack/react-router"

import { ReportsPage } from "@/features/reports-module"

// Thin route (training precedent): routeTree.gen.ts is regenerated
// by the router generator, never hand-edited.
export const Route = createFileRoute("/organization/$orgId/hr/reports/")({
  component: ReportsPageRoute,
})

function ReportsPageRoute() {
  const { orgId } = Route.useParams()
  return <ReportsPage orgId={orgId} />
}
