import { createFileRoute, useNavigate } from "@tanstack/react-router"

import { BomForm } from "@/features/bill-of-materials-module"

export const Route = createFileRoute("/organization/$orgId/boms/edit/$bomId")({
  component: EditBomRoute,
})

function EditBomRoute() {
  const { orgId, bomId } = Route.useParams()
  const navigate = useNavigate()
  return (
    <BomForm
      orgId={orgId}
      bomId={bomId}
      onSaved={(id) =>
        navigate({
          to: "/organization/$orgId/boms/$bomId",
          params: { orgId, bomId: id },
        })
      }
      onCancel={() =>
        navigate({
          to: "/organization/$orgId/boms/$bomId",
          params: { orgId, bomId },
        })
      }
    />
  )
}
