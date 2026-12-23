import { createFileRoute, useNavigate } from "@tanstack/react-router"

import { AssemblyOrderList } from "@/features/assembly-order-module"

export const Route = createFileRoute("/organization/$orgId/assembly-orders/")({
  component: AssemblyOrdersRoute,
})

function AssemblyOrdersRoute() {
  const { orgId } = Route.useParams()
  const navigate = useNavigate()
  return (
    <AssemblyOrderList
      orgId={orgId}
      onViewOrder={(orderId) =>
        navigate({
          to: "/organization/$orgId/assembly-orders/$orderId",
          params: { orgId, orderId },
        })
      }
      onCreateOrder={() =>
        navigate({
          to: "/organization/$orgId/assembly-orders/new",
          params: { orgId },
        })
      }
      onEditOrder={(orderId) =>
        navigate({
          to: "/organization/$orgId/assembly-orders/edit/$orderId",
          params: { orgId, orderId },
        })
      }
      onViewReports={() =>
        navigate({
          to: "/organization/$orgId/assembly-orders/reports",
          params: { orgId },
        })
      }
    />
  )
}
