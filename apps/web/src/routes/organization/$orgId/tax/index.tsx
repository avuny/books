import { createFileRoute } from "@tanstack/react-router"

import { TaxPage } from "@/features/tax-module"

export const Route = createFileRoute("/organization/$orgId/tax/")({
  component: TaxRoutePage,
})

function TaxRoutePage() {
  const { orgId } = Route.useParams()
  return <TaxPage orgId={orgId} />
}
