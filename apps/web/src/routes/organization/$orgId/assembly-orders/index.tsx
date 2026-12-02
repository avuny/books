import { createFileRoute } from "@tanstack/react-router"

import { AssemblyOrdersPage } from "@/features/assembly-order-module"

export const Route = createFileRoute("/organization/$orgId/assembly-orders/")({
  component: AssemblyOrdersRoute,
})

function AssemblyOrdersRoute() {
  const { orgId } = Route.useParams()
  return <AssemblyOrdersPage orgId={orgId} />
}
