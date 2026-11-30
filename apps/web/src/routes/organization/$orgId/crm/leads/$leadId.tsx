import { createFileRoute, useNavigate } from "@tanstack/react-router"

import { LeadDetails } from "@/features/lead-module"

export const Route = createFileRoute("/organization/$orgId/crm/leads/$leadId")({
  component: LeadDetailsPage,
})

function LeadDetailsPage() {
  const { orgId, leadId } = Route.useParams()
  const navigate = useNavigate()

  return (
    <LeadDetails
      orgId={orgId}
      leadId={leadId}
      onBack={() =>
        navigate({ to: "/organization/$orgId/crm/leads", params: { orgId } })
      }
      onViewCustomer={(partyId) =>
        navigate({
          to: "/organization/$orgId/customers/$partyId",
          params: { orgId, partyId },
        })
      }
    />
  )
}
