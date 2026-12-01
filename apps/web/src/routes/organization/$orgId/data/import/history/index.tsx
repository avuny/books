import { createFileRoute } from "@tanstack/react-router"

import { ImportHistory } from "@/features/data-exchange-module"

export const Route = createFileRoute("/organization/$orgId/data/import/history/")({
  component: HistoryPage,
})

function HistoryPage() {
  const { orgId } = Route.useParams()
  return <ImportHistory orgId={orgId} />
}
