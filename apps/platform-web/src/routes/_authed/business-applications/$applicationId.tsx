import { createFileRoute, useNavigate } from "@tanstack/react-router"

import { BusinessApplicationEditor } from "@/features/platform-business-application-module"

export const Route = createFileRoute(
  "/_authed/business-applications/$applicationId"
)({
  component: BusinessApplicationRoute,
})

function BusinessApplicationRoute() {
  const { applicationId } = Route.useParams()
  const navigate = useNavigate()
  return (
    <BusinessApplicationEditor
      applicationId={applicationId}
      onBack={() => navigate({ to: "/business-applications" })}
    />
  )
}
