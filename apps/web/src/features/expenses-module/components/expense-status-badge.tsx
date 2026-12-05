import { Badge } from "@workspace/ui/components/badge"

import type {
  ExpenseAdvanceStatus,
  ExpenseCategoryStatus,
  ExpenseClaimStatus,
  ExpenseLoanInstallmentStatus,
  ExpenseLoanStatus,
} from "../types.js"

export type ExpenseStatusKind =
  | "claim"
  | "advance"
  | "loan"
  | "installment"
  | "category"

export interface ExpenseStatusBadgeProps {
  kind: ExpenseStatusKind
  status:
    | ExpenseClaimStatus
    | ExpenseAdvanceStatus
    | ExpenseLoanStatus
    | ExpenseLoanInstallmentStatus
    | ExpenseCategoryStatus
  /** Already-translated label. */
  label: string
}

type Variant = "default" | "secondary" | "outline" | "destructive"

const CLAIM_VARIANT: Record<ExpenseClaimStatus, Variant> = {
  DRAFT: "outline",
  SUBMITTED: "secondary",
  APPROVED: "default",
  REJECTED: "destructive",
  REIMBURSED: "default",
}

const ADVANCE_VARIANT: Record<ExpenseAdvanceStatus, Variant> = {
  DRAFT: "outline",
  SUBMITTED: "secondary",
  APPROVED: "default",
  REJECTED: "destructive",
  GIVEN: "default",
  SETTLED: "default",
  RECOVERED: "outline",
}

const LOAN_VARIANT: Record<ExpenseLoanStatus, Variant> = {
  DRAFT: "outline",
  SUBMITTED: "secondary",
  APPROVED: "default",
  REJECTED: "destructive",
  DISBURSED: "default",
  REPAID: "default",
}

const INSTALLMENT_VARIANT: Record<ExpenseLoanInstallmentStatus, Variant> = {
  PENDING: "secondary",
  PAID: "default",
}

const CATEGORY_VARIANT: Record<ExpenseCategoryStatus, Variant> = {
  DRAFT: "outline",
  ACTIVE: "default",
  INACTIVE: "secondary",
}

export function ExpenseStatusBadge({
  kind,
  status,
  label,
}: ExpenseStatusBadgeProps) {
  const variant =
    kind === "claim"
      ? CLAIM_VARIANT[status as ExpenseClaimStatus]
      : kind === "advance"
        ? ADVANCE_VARIANT[status as ExpenseAdvanceStatus]
        : kind === "loan"
          ? LOAN_VARIANT[status as ExpenseLoanStatus]
          : kind === "installment"
            ? INSTALLMENT_VARIANT[status as ExpenseLoanInstallmentStatus]
            : CATEGORY_VARIANT[status as ExpenseCategoryStatus]
  return <Badge variant={variant}>{label}</Badge>
}
