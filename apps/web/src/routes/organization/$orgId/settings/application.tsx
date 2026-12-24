import { createFileRoute } from "@tanstack/react-router"

import { ApplicationPage } from "@/features/business-application-module"

export const Route = createFileRoute(
  "/organization/$orgId/settings/application"
)({
  component: ApplicationRoute,
})

function ApplicationRoute() {
  const { orgId } = Route.useParams()
  return <ApplicationPage orgId={orgId} />
}
