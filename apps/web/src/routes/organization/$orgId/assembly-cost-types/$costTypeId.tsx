import { createFileRoute, useNavigate } from "@tanstack/react-router"

import { AssemblyCostTypeDetails } from "@/features/assembly-cost-type-module"

export const Route = createFileRoute(
  "/organization/$orgId/assembly-cost-types/$costTypeId"
)({
  component: AssemblyCostTypeDetailsPage,
})

function AssemblyCostTypeDetailsPage() {
  const { orgId, costTypeId } = Route.useParams()
  const navigate = useNavigate()

  return (
    <AssemblyCostTypeDetails
      orgId={orgId}
      costTypeId={costTypeId}
      onBack={() =>
        navigate({
          to: "/organization/$orgId/assembly-cost-types",
          params: { orgId },
        })
      }
    />
  )
}
