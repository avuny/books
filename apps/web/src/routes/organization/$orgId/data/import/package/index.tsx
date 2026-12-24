import { createFileRoute } from "@tanstack/react-router"

import { PackageImport } from "@/features/data-exchange-module"

export const Route = createFileRoute(
  "/organization/$orgId/data/import/package/"
)({
  component: PackagePage,
})

function PackagePage() {
  const { orgId } = Route.useParams()
  return <PackageImport orgId={orgId} />
}
