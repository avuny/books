import { createFileRoute, useNavigate } from "@tanstack/react-router"

import { LeadList } from "@/features/lead-module"

export const Route = createFileRoute("/organization/$orgId/crm/leads/")({
  component: LeadsPage,
})

function LeadsPage() {
  const { orgId } = Route.useParams()
  const navigate = useNavigate()

  return (
    <LeadList
      orgId={orgId}
      onViewLead={(leadId) =>
        navigate({
          to: "/organization/$orgId/crm/leads/$leadId",
          params: { orgId, leadId },
        })
      }
    />
  )
}
