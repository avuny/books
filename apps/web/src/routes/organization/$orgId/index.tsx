import { createFileRoute, useNavigate } from "@tanstack/react-router"
import { DashboardPage } from "@/features/dashboard-module"
import {
  parseDashboardSearch,
  type DashboardSearch,
} from "@/features/dashboard-module/lib"

export const Route = createFileRoute("/organization/$orgId/")({
  // Optional keys so links to the dashboard without a search stay valid.
  validateSearch: (raw: Record<string, unknown>): Partial<DashboardSearch> => {
    const parsed = parseDashboardSearch(raw)
    return {
      ...(raw.range === undefined ? {} : { range: parsed.range }),
      ...(raw.compare === undefined ? {} : { compare: parsed.compare }),
      ...(parsed.range === "custom"
        ? { from: parsed.from, to: parsed.to }
        : {}),
    }
  },
  component: OrgPage,
})

function OrgPage() {
  const { orgId } = Route.useParams()
  const search = parseDashboardSearch(Route.useSearch())
  const navigate = useNavigate({ from: Route.fullPath })

  return (
    <DashboardPage
      orgId={orgId}
      search={search}
      onSearchChange={(next) => {
        void navigate({ search: next, replace: true })
      }}
      onOpenOrganization={() => {
        void navigate({ to: "/organization/$orgId/details", params: { orgId } })
      }}
    />
  )
}
