import { createFileRoute } from "@tanstack/react-router"

import { ImportHistory } from "@/features/data-exchange-module"
import { parseHistorySearch } from "@/features/data-exchange-module/import/history-filters-model"

export const Route = createFileRoute(
  "/organization/$orgId/data/import/history/"
)({
  component: HistoryPage,
  validateSearch: parseHistorySearch,
})

function HistoryPage() {
  const { orgId } = Route.useParams()
  const search = Route.useSearch()
  const navigate = Route.useNavigate()
  return (
    <ImportHistory
      orgId={orgId}
      search={search}
      onSearchChange={(next) => void navigate({ search: next, replace: true })}
    />
  )
}
