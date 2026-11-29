import { createFileRoute } from "@tanstack/react-router"

import { ImportWizard } from "@/features/data-exchange-module"

export const Route = createFileRoute("/organization/$orgId/data/import/")({
  component: ImportPage,
})

function ImportPage() {
  const { orgId } = Route.useParams()
  return <ImportWizard orgId={orgId} />
}
