import { createFileRoute } from "@tanstack/react-router"

import { BomDetailPage } from "@/features/bill-of-materials-module"

export const Route = createFileRoute("/organization/$orgId/boms/$bomId")({
  component: BomDetailRoute,
})

function BomDetailRoute() {
  const { orgId, bomId } = Route.useParams()
  return <BomDetailPage orgId={orgId} bomId={bomId} />
}
