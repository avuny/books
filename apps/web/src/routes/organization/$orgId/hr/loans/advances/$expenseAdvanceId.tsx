import { createFileRoute, useNavigate } from "@tanstack/react-router"

import { ExpenseAdvanceDetails } from "@/features/expenses-module"

export const Route = createFileRoute(
  "/organization/$orgId/hr/loans/advances/$expenseAdvanceId",
)({
  component: ExpenseAdvanceDetailsPage,
})

function ExpenseAdvanceDetailsPage() {
  const { orgId, expenseAdvanceId } = Route.useParams()
  const navigate = useNavigate()

  return (
    <ExpenseAdvanceDetails
      orgId={orgId}
      expenseAdvanceId={expenseAdvanceId}
      onBack={() =>
        navigate({ to: "/organization/$orgId/hr/loans", params: { orgId } })
      }
    />
  )
}
