import { createFileRoute, useNavigate } from "@tanstack/react-router"

import { AssemblyCostTypeList } from "@/features/assembly-cost-type-module"

export const Route = createFileRoute(
  "/organization/$orgId/assembly-cost-types/"
)({
  component: AssemblyCostTypesPage,
})

function AssemblyCostTypesPage() {
  const { orgId } = Route.useParams()
  const navigate = useNavigate()

  return (
    <AssemblyCostTypeList
      orgId={orgId}
      onViewCostType={(costTypeId) =>
        navigate({
          to: "/organization/$orgId/assembly-cost-types/$costTypeId",
          params: { orgId, costTypeId },
        })
      }
    />
  )
}
