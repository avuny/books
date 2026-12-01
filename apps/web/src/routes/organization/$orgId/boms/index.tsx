import { createFileRoute } from "@tanstack/react-router"

import { BomsPage } from "@/features/bill-of-materials-module"

export const Route = createFileRoute("/organization/$orgId/boms/")({
  component: BomsRoute,
})

function BomsRoute() {
  const { orgId } = Route.useParams()
  return <BomsPage orgId={orgId} />
}
