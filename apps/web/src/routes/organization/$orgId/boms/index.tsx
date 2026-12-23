import { createFileRoute, useNavigate } from "@tanstack/react-router"

import { BomList } from "@/features/bill-of-materials-module"

export const Route = createFileRoute("/organization/$orgId/boms/")({
  component: BomsRoute,
})

function BomsRoute() {
  const { orgId } = Route.useParams()
  const navigate = useNavigate()

  return (
    <BomList
      orgId={orgId}
      onViewBom={(bomId) =>
        navigate({
          to: "/organization/$orgId/boms/$bomId",
          params: { orgId, bomId },
        })
      }
      onCreateBom={() =>
        navigate({ to: "/organization/$orgId/boms/new", params: { orgId } })
      }
      onEditBom={(bomId) =>
        navigate({
          to: "/organization/$orgId/boms/edit/$bomId",
          params: { orgId, bomId },
        })
      }
    />
  )
}
