import { createFileRoute } from "@tanstack/react-router"

import { AssemblyOrderDetailPage } from "@/features/assembly-order-module"

export const Route = createFileRoute("/organization/$orgId/assembly-orders/$orderId")({
  component: AssemblyOrderDetailRoute,
})

function AssemblyOrderDetailRoute() {
  const { orgId, orderId } = Route.useParams()
  return <AssemblyOrderDetailPage orgId={orgId} orderId={orderId} />
}
