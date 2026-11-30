import { createFileRoute } from "@tanstack/react-router"

import { AssemblyCostTypesPage } from "@/features/assembly-cost-type-module"

export const Route = createFileRoute("/organization/$orgId/assembly-cost-types")({
  component: AssemblyCostTypesRoute,
})

function AssemblyCostTypesRoute() {
  const { orgId } = Route.useParams()
  return <AssemblyCostTypesPage orgId={orgId} />
}
