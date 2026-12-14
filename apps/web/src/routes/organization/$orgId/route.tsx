import { Outlet, createFileRoute, useLocation } from "@tanstack/react-router"

import { OrgDashboardLayout } from "@/features/organization"
import { ModuleRouteGuard } from "@/features/module-switch-module"

export const Route = createFileRoute("/organization/$orgId")({
  component: OrgLayout,
})

function OrgLayout() {
  const { orgId } = Route.useParams()
  const location = useLocation()
  const isSettings = location.pathname.startsWith(
    `/organization/${orgId}/settings`
  )

  if (isSettings) {
    return <Outlet />
  }

  return (
    <OrgDashboardLayout orgId={orgId}>
      {/* A screen whose module is switched off or not in the plan says so here, whichever way it
          was reached, instead of offering a save the server refuses (#1080). */}
      <ModuleRouteGuard orgId={orgId}>
        <Outlet />
      </ModuleRouteGuard>
    </OrgDashboardLayout>
  )
}
