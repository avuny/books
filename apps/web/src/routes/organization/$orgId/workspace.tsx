import { createFileRoute } from "@tanstack/react-router"
import { ModeWorkspacePage } from "@/features/workspace-module"

export const Route = createFileRoute("/organization/$orgId/workspace")({
  // The mode is a request, not an authority: the server answers with the one it actually selected.
  validateSearch: (raw: Record<string, unknown>) => ({
    mode: typeof raw.mode === "string" && raw.mode.length > 0 ? raw.mode : undefined,
  }),
  component: WorkspacePage,
})

function WorkspacePage() {
  const { orgId } = Route.useParams()
  const { mode } = Route.useSearch()
  return <ModeWorkspacePage orgId={orgId} mode={mode} />
}
