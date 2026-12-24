import { createFileRoute } from "@tanstack/react-router"
import { NoModePage } from "@/features/workspace-module"

export const Route = createFileRoute("/organization/$orgId/$")({
  component: NoModeRoute,
})

// A path under the organisation that no route declares belongs to no app mode
// (#1866 case 3): say so inside the shell, with a way back, instead of the bare
// router not-found losing the shell entirely.
function NoModeRoute() {
  const { orgId } = Route.useParams()
  return <NoModePage orgId={orgId} />
}
