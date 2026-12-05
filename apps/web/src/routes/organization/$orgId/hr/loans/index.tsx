import { createFileRoute, useNavigate } from "@tanstack/react-router"

import { LoansPage } from "@/features/expenses-module"

export const Route = createFileRoute("/organization/$orgId/hr/loans/")({
  component: LoansPageRoute,
})

function LoansPageRoute() {
  const { orgId } = Route.useParams()
  const navigate = useNavigate()

  return (
    <LoansPage
      orgId={orgId}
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
