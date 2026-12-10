import { createFileRoute, useNavigate } from "@tanstack/react-router"

import { OnboardingPage } from "@/features/onboarding-module"

export const Route = createFileRoute("/organization/$orgId/hr/checklists/")({
  component: ChecklistsPageRoute,
})

function ChecklistsPageRoute() {
  const { orgId } = Route.useParams()
  const navigate = useNavigate()

  return (
    <OnboardingPage
      orgId={orgId}
      onViewInstance={(checklistInstanceId) =>
        navigate({
          to: "/organization/$orgId/hr/checklists/$checklistInstanceId",
          params: { orgId, checklistInstanceId },
        })
      }
    />
  )
}
