import { createFileRoute } from "@tanstack/react-router"

import { DataExchangeDiagnostics } from "@/features/data-exchange-module"

export const Route = createFileRoute("/organization/$orgId/data/diagnostics/")({
  component: DiagnosticsPage,
})

function DiagnosticsPage() {
  const { orgId } = Route.useParams()
  return <DataExchangeDiagnostics orgId={orgId} />
}
