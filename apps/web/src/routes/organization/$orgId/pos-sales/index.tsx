import { createFileRoute, useNavigate } from "@tanstack/react-router"

import { SaleHistory } from "@/features/pos-sale-module"

export const Route = createFileRoute("/organization/$orgId/pos-sales/")({
  component: PosSalesPage,
})

function PosSalesPage() {
  const { orgId } = Route.useParams()
  const navigate = useNavigate()
  return (
    <SaleHistory
      orgId={orgId}
      onNewSale={() =>
        navigate({
          to: "/organization/$orgId/pos-sales/new",
          params: { orgId },
        })
      }
    />
  )
}
