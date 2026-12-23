import { createFileRoute, useNavigate } from "@tanstack/react-router"

import { BomForm } from "@/features/bill-of-materials-module"

export const Route = createFileRoute("/organization/$orgId/boms/new")({
  component: NewBomRoute,
})

function NewBomRoute() {
  const { orgId } = Route.useParams()
  const navigate = useNavigate()
  return (
    <BomForm
      orgId={orgId}
      onSaved={(id) =>
        navigate({
          to: "/organization/$orgId/boms/$bomId",
          params: { orgId, bomId: id },
        })
      }
      onCancel={() =>
        navigate({ to: "/organization/$orgId/boms", params: { orgId } })
      }
    />
  )
}
