import { createFileRoute } from "@tanstack/react-router"

import { AttachmentsArchive } from "@/features/attachment-module"
import { ExportWizard, PackageExport } from "@/features/data-exchange-module"

export const Route = createFileRoute("/organization/$orgId/data/export/")({
  component: ExportPage,
  validateSearch: (search: Record<string, unknown>): { entity?: string } =>
    typeof search.entity === "string" ? { entity: search.entity } : {},
})

function ExportPage() {
  const { orgId } = Route.useParams()
  const { entity } = Route.useSearch()
  return (
    <>
      <ExportWizard orgId={orgId} initialEntity={entity} />
      <PackageExport orgId={orgId} />
      <AttachmentsArchive orgId={orgId} />
    </>
  )
}
