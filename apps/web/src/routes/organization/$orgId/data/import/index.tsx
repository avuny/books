import { createFileRoute } from "@tanstack/react-router"

import { ImportWizard } from "@/features/data-exchange-module"

export const Route = createFileRoute("/organization/$orgId/data/import/")({
  component: ImportPage,
  validateSearch: (search: Record<string, unknown>): { entity?: string } =>
    typeof search.entity === "string" ? { entity: search.entity } : {},
})

function ImportPage() {
  const { orgId } = Route.useParams()
  const { entity } = Route.useSearch()
  return <ImportWizard orgId={orgId} initialEntity={entity} />
}
