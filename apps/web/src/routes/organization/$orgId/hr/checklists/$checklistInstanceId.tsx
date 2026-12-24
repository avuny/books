import { createFileRoute, useNavigate } from "@tanstack/react-router"

import { ChecklistInstanceDetails } from "@/features/onboarding-module"

export const Route = createFileRoute(
  "/organization/$orgId/hr/checklists/$checklistInstanceId"
)({
  component: ChecklistInstanceDetailsRoute,
})

function ChecklistInstanceDetailsRoute() {
  const { orgId, checklistInstanceId } = Route.useParams()
  const navigate = useNavigate()

  return (
    <ChecklistInstanceDetails
      orgId={orgId}
      checklistInstanceId={checklistInstanceId}
      onBack={() =>
        navigate({
          to: "/organization/$orgId/hr/checklists",
          params: { orgId },
        })
      }
    />
  )
}
