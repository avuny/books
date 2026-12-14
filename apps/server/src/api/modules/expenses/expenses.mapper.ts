import type {
  HrAdvance,
  HrExpenseCategory,
  HrExpenseClaim,
  HrExpenseClaimLine,
  HrLoan,
  HrLoanInstallment,
} from "@avuny/db"
import type { AccountMappingKey } from "@avuny/contracts"
import type {
  ExpenseAdvanceDto,
  ExpenseCategoryDto,
  ExpenseClaimDto,
  ExpenseClaimLineDto,
  ExpenseEmployeeBalanceDto,
  ExpenseLoanDto,
  ExpenseLoanInstallmentDto,
} from "@avuny/contracts/expenses"
import { loanOutstandingMinor } from "./expenses.rules.js"

/**
 * Expenses DTO mappers (HR 07, #470). Drizzle `money()` is bigint in
 * number mode, so DB amounts arrive as JS numbers (exact below 2^53;
 * the contracts cap is 15 digits) and convert to the contracts digit
 * strings with `String(n)` — never a float, never rounding. Drizzle
 * `date()` columns are plain YYYY-MM-DD strings, never Date objects:
 * pass them through, never call toISOString() on them. Timestamps
 * convert with toISOString(); nulls stay null. DTOs carry employee
 * ids only — never employee PII (H7): the sensitive-field matrix
 * test asserts no national id or birth date leaks through any
 * expenses list.
 *
 * Name mapping (contracts is the authority; the DB keeps its own
 * column names): DB `amount_minor` / `settled_amount_minor` /
 * `principal_minor` / `total_amount_minor` -> DTO `amountMinor` /
 * `settledAmountMinor` / `principalMinor` / `totalAmountMinor`;
 * DB `expense_category_id` -> DTO `categoryId`; DB `claim_id` ->
 * DTO `claimId`; DB `loan_id` -> DTO `loanId`. `balanceMinor` and
 * `outstandingMinor` are computed here from the stored numbers, never
 * stored (leave `days_computed` precedent). The installments table
 * has no `deleted_at` column (append-only, H8), so the DTO's
 * `deletedAt` is always null — the installment DTO carries no
 * `deletedAt` field at all.
 */
export function toExpenseCategoryDto(row: HrExpenseCategory): ExpenseCategoryDto {
  return {
    id: row.id,
    orgId: row.orgId,
    code: row.code,
    nameEn: row.nameEn,
    nameAr: row.nameAr,
    descriptionEn: row.descriptionEn,
    descriptionAr: row.descriptionAr,
    expenseMappingKey: (row.expenseMappingKey ??
      null) as AccountMappingKey | null,
    requiresReceipt: row.requiresReceipt,
    approvalThresholdMinor:
      row.approvalThresholdMinor === null
        ? null
        : String(row.approvalThresholdMinor),
    status: row.status as ExpenseCategoryDto["status"],
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    deletedAt: row.deletedAt ? row.deletedAt.toISOString() : null,
  }
}

export function toExpenseClaimLineDto(
  row: HrExpenseClaimLine
): ExpenseClaimLineDto {
  return {
    id: row.id,
    orgId: row.orgId,
    claimId: row.claimId,
    categoryId: row.expenseCategoryId,
    expenseDate: row.expenseDate,
    description: row.description,
    amountMinor: String(row.amountMinor),
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    deletedAt: row.deletedAt ? row.deletedAt.toISOString() : null,
  }
}

export function toExpenseClaimDto(
  row: HrExpenseClaim,
  lines: HrExpenseClaimLine[]
): ExpenseClaimDto {
  return {
    id: row.id,
    orgId: row.orgId,
    employeeId: row.employeeId,
    currency: row.currency,
    totalAmountMinor: String(row.totalAmountMinor),
    status: row.status as ExpenseClaimDto["status"],
    lines: lines.map(toExpenseClaimLineDto),
    note: row.note,
    requestedBy: row.requestedBy,
    decidedBy: row.decidedBy,
    decidedAt: row.decidedAt ? row.decidedAt.toISOString() : null,
    decisionNote: row.decisionNote,
    reimbursedAt: row.reimbursedAt ? row.reimbursedAt.toISOString() : null,
    reimbursementMethod:
      row.reimbursementMethod as ExpenseClaimDto["reimbursementMethod"],
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    deletedAt: row.deletedAt ? row.deletedAt.toISOString() : null,
  }
}

export function toExpenseAdvanceDto(row: HrAdvance): ExpenseAdvanceDto {
  return {
    id: row.id,
    orgId: row.orgId,
    employeeId: row.employeeId,
    amountMinor: String(row.amountMinor),
    settledAmountMinor: String(row.settledAmountMinor),
    balanceMinor: String(row.amountMinor - row.settledAmountMinor),
    currency: row.currency,
    purpose: row.purpose,
    status: row.status as ExpenseAdvanceDto["status"],
    requestedBy: row.requestedBy,
    decidedBy: row.decidedBy,
    decidedAt: row.decidedAt ? row.decidedAt.toISOString() : null,
    decisionNote: row.decisionNote,
    givenAt: row.givenAt ? row.givenAt.toISOString() : null,
    settledAt: row.settledAt ? row.settledAt.toISOString() : null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    deletedAt: row.deletedAt ? row.deletedAt.toISOString() : null,
  }
}

export function toExpenseLoanInstallmentDto(
  row: HrLoanInstallment
): ExpenseLoanInstallmentDto {
  return {
    id: row.id,
    orgId: row.orgId,
    loanId: row.loanId,
    sequence: row.sequence,
    dueDate: row.dueDate,
    amountMinor: String(row.amountMinor),
    status: row.status as ExpenseLoanInstallmentDto["status"],
    paidAt: row.paidAt ? row.paidAt.toISOString() : null,
    payrollRunId: row.payrollRunId,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  }
}

export function toExpenseLoanDto(
  row: HrLoan,
  installments: HrLoanInstallment[]
): ExpenseLoanDto {
  const paidAmounts = installments
    .filter((i) => i.status === "PAID")
    .map((i) => String(i.amountMinor))
  return {
    id: row.id,
    orgId: row.orgId,
    employeeId: row.employeeId,
    principalMinor: String(row.principalMinor),
    outstandingMinor: loanOutstandingMinor(
      String(row.principalMinor),
      paidAmounts
    ),
    currency: row.currency,
    purpose: row.purpose,
    installmentCount: row.installmentCount,
    status: row.status as ExpenseLoanDto["status"],
    installments: installments.map(toExpenseLoanInstallmentDto),
    firstDueDate: row.firstDueDate,
    requestedBy: row.requestedBy,
    decidedBy: row.decidedBy,
    decidedAt: row.decidedAt ? row.decidedAt.toISOString() : null,
    decisionNote: row.decisionNote,
    disbursedAt: row.disbursedAt ? row.disbursedAt.toISOString() : null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    deletedAt: row.deletedAt ? row.deletedAt.toISOString() : null,
  }
}

/**
 * A computed employee balance (R1): every figure is derived by the
 * service at read time from the stored documents; nothing here is a
 * stored editable number. The caller passes the already-computed
 * parts; this mapper only shapes the DTO, with `asOfDate` the date
 * the balance was computed for.
 */
export function toExpenseEmployeeBalanceDto(input: {
  employeeId: string
  currency: string
  openClaimsMinor: string
  unreimbursedApprovedMinor: string
  openAdvancesMinor: string
  openLoansMinor: string
  asOfDate: string
}): ExpenseEmployeeBalanceDto {
  return {
    employeeId: input.employeeId,
    currency: input.currency,
    openClaimsMinor: input.openClaimsMinor,
    unreimbursedApprovedMinor: input.unreimbursedApprovedMinor,
    openAdvancesMinor: input.openAdvancesMinor,
    openLoansMinor: input.openLoansMinor,
    asOfDate: input.asOfDate,
  }
}
