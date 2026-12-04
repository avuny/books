import { createFileRoute, useNavigate } from "@tanstack/react-router"

import { BomDetails } from "@/features/bill-of-materials-module"

export const Route = createFileRoute("/organization/$orgId/boms/$bomId")({
  component: BomDetailsRoute,
})

function BomDetailsRoute() {
  const { orgId, bomId } = Route.useParams()
  const navigate = useNavigate()
  return (
    <BomDetails
      orgId={orgId}
      bomId={bomId}
      onBack={() =>
        navigate({ to: "/organization/$orgId/boms", params: { orgId } })
      }
      onEdit={(id) =>
        navigate({
          to: "/organization/$orgId/boms/edit/$bomId",
          params: { orgId, bomId: id },
        })
      }
      onDeleted={() =>
        navigate({ to: "/organization/$orgId/boms", params: { orgId } })
      }
    />
  )
}
