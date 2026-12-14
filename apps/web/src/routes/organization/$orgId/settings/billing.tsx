import { createFileRoute } from "@tanstack/react-router"

import { BillingPage } from "@/features/billing-module"

export const Route = createFileRoute("/organization/$orgId/settings/billing")({
  component: BillingRoute,
})

function BillingRoute() {
  const { orgId } = Route.useParams()
  return <BillingPage orgId={orgId} />
}
