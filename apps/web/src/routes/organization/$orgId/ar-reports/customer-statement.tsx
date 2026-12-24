import { createFileRoute } from "@tanstack/react-router"

import { CustomerStatementScreen } from "@/features/sales-invoice-module/reports/statement"

export const Route = createFileRoute(
  "/organization/$orgId/ar-reports/customer-statement"
)({
  component: CustomerStatementPage,
})

function CustomerStatementPage() {
  const { orgId } = Route.useParams()
  return <CustomerStatementScreen orgId={orgId} />
}
