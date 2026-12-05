import { createFileRoute, useNavigate } from "@tanstack/react-router"

import { ExpenseClaimDetails } from "@/features/expenses-module"

export const Route = createFileRoute(
  "/organization/$orgId/hr/expenses/$expenseClaimId",
)({
  component: ExpenseClaimDetailsPage,
})

function ExpenseClaimDetailsPage() {
  const { orgId, expenseClaimId } = Route.useParams()
  const navigate = useNavigate()

  return (
    <ExpenseClaimDetails
      orgId={orgId}
      expenseClaimId={expenseClaimId}
      onBack={() =>
        navigate({ to: "/organization/$orgId/hr/expenses", params: { orgId } })
      }
    />
  )
}
