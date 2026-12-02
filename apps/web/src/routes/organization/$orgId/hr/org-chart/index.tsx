import { createFileRoute } from "@tanstack/react-router"

import { OrgChartPage } from "@/features/org-structure-module"

export const Route = createFileRoute("/organization/$orgId/hr/org-chart/")({
  component: OrgChartRoutePage,
})

function OrgChartRoutePage() {
  const { orgId } = Route.useParams()

  return <OrgChartPage orgId={orgId} />
}
