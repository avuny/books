import { createFileRoute, useNavigate } from "@tanstack/react-router"

import { ExpenseLoanDetails } from "@/features/expenses-module"

export const Route = createFileRoute(
  "/organization/$orgId/hr/loans/$expenseLoanId",
)({
  component: ExpenseLoanDetailsPage,
})

function ExpenseLoanDetailsPage() {
  const { orgId, expenseLoanId } = Route.useParams()
  const navigate = useNavigate()

  return (
    <ExpenseLoanDetails
      orgId={orgId}
      expenseLoanId={expenseLoanId}
      onBack={() =>
        navigate({ to: "/organization/$orgId/hr/loans", params: { orgId } })
      }
    />
  )
}
