import { createFileRoute } from "@tanstack/react-router"

import { ModulesPage } from "@/features/module-switch-module"

export const Route = createFileRoute("/organization/$orgId/settings/modules")({
  component: ModulesRoute,
})

function ModulesRoute() {
  const { orgId } = Route.useParams()
  return <ModulesPage orgId={orgId} />
}
