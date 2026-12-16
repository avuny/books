import { createFileRoute } from "@tanstack/react-router"

import { SalesReturnList } from "@/features/sales-return-module"

export const Route = createFileRoute("/organization/$orgId/sales-returns/")({
  component: SalesReturnsPage,
})

function SalesReturnsPage() {
  const { orgId } = Route.useParams()
  return <SalesReturnList orgId={orgId} />
}
