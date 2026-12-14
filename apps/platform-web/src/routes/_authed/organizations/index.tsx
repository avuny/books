import { createFileRoute } from "@tanstack/react-router"

import { OrganizationList } from "@/features/platform-organization-module"

export const Route = createFileRoute("/_authed/organizations/")({
  component: OrganizationList,
})
