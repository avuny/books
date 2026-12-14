import { createFileRoute, useNavigate } from "@tanstack/react-router"

import { ExpensesPage } from "@/features/expenses-module"

export const Route = createFileRoute("/organization/$orgId/hr/expenses/")({
  component: ExpensesPageRoute,
})

function ExpensesPageRoute() {
  const { orgId } = Route.useParams()
  const navigate = useNavigate()

  return (
    <ExpensesPage
      orgId={orgId}
      onViewClaim={(expenseClaimId) =>
        navigate({
          to: "/organization/$orgId/hr/expenses/$expenseClaimId",
          params: { orgId, expenseClaimId },
        })
      }
      onViewAdvance={(expenseAdvanceId) =>
        navigate({
          to: "/organization/$orgId/hr/loans/advances/$expenseAdvanceId",
          params: { orgId, expenseAdvanceId },
        })
      }
      onViewLoan={(expenseLoanId) =>
        navigate({
          to: "/organization/$orgId/hr/loans/$expenseLoanId",
          params: { orgId, expenseLoanId },
        })
      }
    />
  )
}
