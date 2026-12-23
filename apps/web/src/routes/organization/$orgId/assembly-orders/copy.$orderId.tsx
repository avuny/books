import { createFileRoute, useNavigate } from "@tanstack/react-router"

import { AssemblyOrderForm } from "@/features/assembly-order-module"

export const Route = createFileRoute(
  "/organization/$orgId/assembly-orders/copy/$orderId"
)({
  component: CopyAssemblyOrderRoute,
})

function CopyAssemblyOrderRoute() {
  const { orgId, orderId } = Route.useParams()
  const navigate = useNavigate()
  return (
    <AssemblyOrderForm
      orgId={orgId}
      copyFromOrderId={orderId}
      onSaved={(id) =>
        navigate({
          to: "/organization/$orgId/assembly-orders/$orderId",
          params: { orgId, orderId: id },
        })
      }
      onCancel={() =>
        navigate({
          to: "/organization/$orgId/assembly-orders/$orderId",
          params: { orgId, orderId },
        })
      }
    />
  )
}
