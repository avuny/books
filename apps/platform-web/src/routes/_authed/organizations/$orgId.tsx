import { createFileRoute } from "@tanstack/react-router"

import { OrganizationDetail } from "@/features/platform-organization-module"

export const Route = createFileRoute("/_authed/organizations/$orgId")({
  component: OrgRoute,
})

function OrgRoute() {
  const { orgId } = Route.useParams()
  return <OrganizationDetail orgId={orgId} />
}
