import { createFileRoute } from "@tanstack/react-router"

import { FeaturesPage } from "@/features/feature-switch-module"

export const Route = createFileRoute("/organization/$orgId/settings/features")({
  component: FeaturesRoute,
})

function FeaturesRoute() {
  const { orgId } = Route.useParams()
  return <FeaturesPage orgId={orgId} />
}
