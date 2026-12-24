import { createFileRoute, useNavigate } from "@tanstack/react-router"

import { AssemblyOrderForm } from "@/features/assembly-order-module"

export const Route = createFileRoute(
  "/organization/$orgId/assembly-orders/new"
)({
  component: NewAssemblyOrderRoute,
})

function NewAssemblyOrderRoute() {
  const { orgId } = Route.useParams()
  const navigate = useNavigate()
  return (
    <AssemblyOrderForm
      orgId={orgId}
      onSaved={(id) =>
        navigate({
          to: "/organization/$orgId/assembly-orders/$orderId",
          params: { orgId, orderId: id },
        })
      }
      onCancel={() =>
        navigate({
          to: "/organization/$orgId/assembly-orders",
          params: { orgId },
        })
      }
    />
  )
}
