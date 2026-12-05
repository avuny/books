import { describe, expect, it } from "vitest"

import {
  normalizeExpenseAdvance,
  normalizeExpenseCategory,
  normalizeExpenseClaim,
  normalizeExpenseEmployeeBalance,
  normalizeExpenseLoan,
} from "./expenses-api"
import type {
  ExpenseAdvanceDto,
  ExpenseCategoryDto,
  ExpenseClaimDto,
  ExpenseEmployeeBalanceDto,
  ExpenseLoanDto,
} from "./types"

// Complete contracts DTOs: the normalizers are pass-throughs of what
// the server sends (the API always returns every field), so the tests
// assert shape preservation, not default-filling.
const rawClaim: ExpenseClaimDto = {
  id: "claim-1",
  orgId: "org-1",
  employeeId: "employee-1",
  currency: "USD",
  totalAmountMinor: "12550",
  status: "SUBMITTED",
  lines: [
    {
      id: "line-1",
      orgId: "org-1",
      claimId: "claim-1",
      categoryId: "category-1",
      expenseDate: "2026-12-01",
      description: "Taxi to the airport",
      amountMinor: "12550",
      createdAt: "2026-12-05T00:00:00.000Z",
      updatedAt: "2026-12-05T00:00:00.000Z",
      deletedAt: null,
    },
  ],
  note: "Trip to Cairo",
  requestedBy: "employee-1",
  decidedBy: null,
  decidedAt: null,
  decisionNote: null,
  reimbursedAt: null,
  reimbursementMethod: null,
  createdAt: "2026-12-05T00:00:00.000Z",
  updatedAt: "2026-12-05T00:00:00.000Z",
  deletedAt: null,
}

const rawAdvance: ExpenseAdvanceDto = {
  id: "advance-1",
  orgId: "org-1",
  employeeId: "employee-1",
  amountMinor: "50000",
  settledAmountMinor: "20000",
  balanceMinor: "30000",
  currency: "USD",
  purpose: "Field trip float",
  status: "GIVEN",
  requestedBy: "employee-1",
  decidedBy: "employee-2",
  decidedAt: "2026-12-05T01:00:00.000Z",
  decisionNote: null,
  givenAt: "2026-12-05T02:00:00.000Z",
  settledAt: null,
  createdAt: "2026-12-05T00:00:00.000Z",
  updatedAt: "2026-12-05T02:00:00.000Z",
  deletedAt: null,
}

const rawLoan: ExpenseLoanDto = {
  id: "loan-1",
  orgId: "org-1",
  employeeId: "employee-1",
  principalMinor: "100000",
  outstandingMinor: "66668",
  currency: "USD",
  purpose: "Emergency loan",
  installmentCount: 3,
  status: "DISBURSED",
  installments: [
    {
      id: "inst-1",
      orgId: "org-1",
      loanId: "loan-1",
      sequence: 1,
      dueDate: "2027-01-01",
      amountMinor: "33333",
      status: "PAID",
      paidAt: "2027-01-01T00:00:00.000Z",
      payrollRunId: "run-1",
      createdAt: "2026-12-05T00:00:00.000Z",
      updatedAt: "2027-01-01T00:00:00.000Z",
    },
    {
      id: "inst-2",
      orgId: "org-1",
      loanId: "loan-1",
      sequence: 2,
      dueDate: "2027-02-01",
      amountMinor: "33333",
      status: "PENDING",
      paidAt: null,
      payrollRunId: null,
      createdAt: "2026-12-05T00:00:00.000Z",
      updatedAt: "2026-12-05T00:00:00.000Z",
    },
    {
      id: "inst-3",
      orgId: "org-1",
      loanId: "loan-1",
      sequence: 3,
      dueDate: "2027-03-01",
      amountMinor: "33334",
      status: "PENDING",
      paidAt: null,
      payrollRunId: null,
      createdAt: "2026-12-05T00:00:00.000Z",
      updatedAt: "2026-12-05T00:00:00.000Z",
    },
  ],
  firstDueDate: "2027-01-01",
  requestedBy: "employee-1",
  decidedBy: "employee-2",
  decidedAt: "2026-12-05T01:00:00.000Z",
  decisionNote: null,
  disbursedAt: "2026-12-05T03:00:00.000Z",
  createdAt: "2026-12-05T00:00:00.000Z",
  updatedAt: "2026-12-05T03:00:00.000Z",
  deletedAt: null,
}

const rawCategory: ExpenseCategoryDto = {
  id: "category-1",
  orgId: "org-1",
  code: "TRAVEL",
  nameEn: "Travel",
  nameAr: "سفر",
  descriptionEn: null,
  descriptionAr: null,
  expenseMappingKey: null,
  requiresReceipt: true,
  approvalThresholdMinor: "100000",
  status: "ACTIVE",
  createdAt: "2026-12-05T00:00:00.000Z",
  updatedAt: "2026-12-05T00:00:00.000Z",
  deletedAt: null,
}

const rawBalance: ExpenseEmployeeBalanceDto = {
  employeeId: "employee-1",
  currency: "USD",
  openClaimsMinor: "12550",
  unreimbursedApprovedMinor: "0",
  openAdvancesMinor: "30000",
  openLoansMinor: "66668",
  asOfDate: "2026-12-05",
}

describe("expenses-api normalization", () => {
  it("passes a claim DTO through unchanged, lines included", () => {
    expect(normalizeExpenseClaim(rawClaim)).toEqual(rawClaim)
  })

  it("keeps present values untouched on a decided claim", () => {
    const claim = normalizeExpenseClaim({
      ...rawClaim,
      status: "APPROVED",
      decidedBy: "employee-2",
      decidedAt: "2026-12-05T01:00:00.000Z",
      decisionNote: "Approved",
    })
    expect(claim.status).toBe("APPROVED")
    expect(claim.decidedBy).toBe("employee-2")
    expect(claim.decisionNote).toBe("Approved")
    // Money stays an integer minor-unit string: never a float.
    expect(claim.totalAmountMinor).toBe("12550")
    // The server sends no denormalized names.
    expect("employeeName" in claim).toBe(false)
    expect("categoryName" in claim).toBe(false)
  })

  it("passes an advance DTO through unchanged", () => {
    expect(normalizeExpenseAdvance(rawAdvance)).toEqual(rawAdvance)
    expect(normalizeExpenseAdvance(rawAdvance).balanceMinor).toBe("30000")
  })

  it("passes a loan DTO through unchanged, schedule included", () => {
    const loan = normalizeExpenseLoan(rawLoan)
    expect(loan).toEqual(rawLoan)
    // Equal installments, last taking the remainder (100000 / 3).
    expect(loan.installments.map((i) => i.amountMinor)).toEqual([
      "33333",
      "33333",
      "33334",
    ])
    expect(loan.outstandingMinor).toBe("66668")
  })

  it("passes a category DTO through unchanged", () => {
    expect(normalizeExpenseCategory(rawCategory)).toEqual(rawCategory)
  })

  it("passes an employee balance DTO through unchanged", () => {
    expect(normalizeExpenseEmployeeBalance(rawBalance)).toEqual(rawBalance)
  })
})
