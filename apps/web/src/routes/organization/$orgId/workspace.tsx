import { createFileRoute } from "@tanstack/react-router"
import { ModeWorkspacePage } from "@/features/workspace-module"

export const Route = createFileRoute("/organization/$orgId/workspace")({
  // The mode is a request, not an authority: the server answers with the one it actually selected.
  // Optional keys so links naming only one of mode/landing stay valid.
  validateSearch: (
    raw: Record<string, unknown>
  ): Partial<{ mode: string; landing: "default" }> => ({
    ...(typeof raw.mode === "string" && raw.mode.length > 0
      ? { mode: raw.mode }
      : {}),
    // Post-creation landing (#1917): arrives naming no mode; the workspace
    // routes into the server-selected default once it answers.
    ...(raw.landing === "default" ? { landing: "default" as const } : {}),
  }),
  component: WorkspacePage,
})

function WorkspacePage() {
  const { orgId } = Route.useParams()
  const { mode, landing } = Route.useSearch()
  return (
    <ModeWorkspacePage
      orgId={orgId}
      mode={mode}
      landing={landing === "default"}
    />
  )
}
