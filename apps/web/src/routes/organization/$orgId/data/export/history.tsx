import { createFileRoute } from "@tanstack/react-router"

import { ExportHistory } from "@/features/data-exchange-module"

export const Route = createFileRoute(
  "/organization/$orgId/data/export/history"
)({
  component: HistoryPage,
})

function HistoryPage() {
  const { orgId } = Route.useParams()
  return <ExportHistory orgId={orgId} />
}
