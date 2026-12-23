import { createFileRoute, useNavigate } from "@tanstack/react-router"

import { NewSale } from "@/features/pos-sale-module"

export const Route = createFileRoute("/organization/$orgId/pos-sales/new")({
  component: NewSalePage,
})

function NewSalePage() {
  const { orgId } = Route.useParams()
  const navigate = useNavigate()
  return (
    <NewSale
      orgId={orgId}
      onOpenHistory={() =>
        navigate({ to: "/organization/$orgId/pos-sales", params: { orgId } })
      }
    />
  )
}
