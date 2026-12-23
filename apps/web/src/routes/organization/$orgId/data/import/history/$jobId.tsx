import { createFileRoute } from "@tanstack/react-router"

import { ImportJobDetail } from "@/features/data-exchange-module"

export const Route = createFileRoute(
  "/organization/$orgId/data/import/history/$jobId"
)({
  component: JobPage,
})

function JobPage() {
  const { orgId, jobId } = Route.useParams()
  return <ImportJobDetail orgId={orgId} jobId={jobId} />
}
