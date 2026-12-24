import { createFileRoute, useNavigate } from "@tanstack/react-router"

import { AssemblyCostBreakdown } from "@/features/assembly-order-module"

export const Route = createFileRoute(
  "/organization/$orgId/assembly-orders/cost-breakdown/$orderId"
)({
  component: AssemblyCostBreakdownRoute,
})

function AssemblyCostBreakdownRoute() {
  const { orgId, orderId } = Route.useParams()
  const navigate = useNavigate()
  return (
    <AssemblyCostBreakdown
      orgId={orgId}
      orderId={orderId}
      onBack={() =>
        navigate({
          to: "/organization/$orgId/assembly-orders/$orderId",
          params: { orgId, orderId },
        })
      }
    />
  )
}
