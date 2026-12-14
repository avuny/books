import { describe, expect, it } from "vitest"
import {
  EXPENSE_ADVANCE_AUDIT_EVENTS,
  EXPENSE_ADVANCE_STATUSES,
  EXPENSE_CATEGORY_AUDIT_EVENTS,
  EXPENSE_CATEGORY_STATUSES,
  EXPENSE_CLAIM_AUDIT_EVENTS,
  EXPENSE_CLAIM_DECISIONS,
  EXPENSE_CLAIM_STATUSES,
  EXPENSE_LOAN_AUDIT_EVENTS,
  EXPENSE_LOAN_INSTALLMENT_STATUSES,
  EXPENSE_LOAN_STATUSES,
  EXPENSE_PAYOUT_METHODS,
  EXPENSE_REIMBURSEMENT_METHODS,
} from "./constants.js"
import { ExpenseErrorCode } from "./errors.js"

describe("expenses constants (CT-ENUM)", () => {
  it("defines the expense claim lifecycle (expenses SPEC §3, §4 R5)", () => {
    expect(EXPENSE_CLAIM_STATUSES).toEqual([
      "DRAFT",
      "SUBMITTED",
      "APPROVED",
      "REJECTED",
      "REIMBURSED",
    ])
  })

  it("defines the claim / advance / loan decisions (SPEC §4 R2)", () => {
    expect(EXPENSE_CLAIM_DECISIONS).toEqual(["APPROVED", "REJECTED"])
  })

  it("defines the advance lifecycle (SPEC §3, §4 R5)", () => {
    expect(EXPENSE_ADVANCE_STATUSES).toEqual([
      "DRAFT",
      "SUBMITTED",
      "APPROVED",
      "REJECTED",
      "GIVEN",
      "SETTLED",
      "RECOVERED",
    ])
  })

  it("defines the loan lifecycle (SPEC §3, §4 R3; no interest, D-HR-14)", () => {
    expect(EXPENSE_LOAN_STATUSES).toEqual([
      "DRAFT",
      "SUBMITTED",
      "APPROVED",
      "REJECTED",
      "DISBURSED",
      "REPAID",
    ])
  })

  it("defines the loan installment lifecycle (SPEC §4 R3)", () => {
    expect(EXPENSE_LOAN_INSTALLMENT_STATUSES).toEqual(["PENDING", "PAID"])
  })

  it("defines the shared DRAFT / ACTIVE / INACTIVE lifecycle for expense categories (D-HR-8, D-HR-15)", () => {
    expect(EXPENSE_CATEGORY_STATUSES).toEqual(["DRAFT", "ACTIVE", "INACTIVE"])
  })

  it("defines the reimbursement methods (SPEC §4 R5)", () => {
    expect(EXPENSE_REIMBURSEMENT_METHODS).toEqual(["PAYROLL", "CASH", "BANK"])
  })

  it("defines the payout methods for advances and loans (SPEC §4 R5)", () => {
    expect(EXPENSE_PAYOUT_METHODS).toEqual(["CASH", "BANK"])
  })

  it("defines expenses error codes where keys equal values", () => {
    expect(Object.keys(ExpenseErrorCode).length).toBe(36)
    for (const [key, value] of Object.entries(ExpenseErrorCode)) {
      expect(key).toBe(value)
    }
  })

  it("defines the audit events for claims, advances, loans and categories (H13)", () => {
    expect(EXPENSE_CLAIM_AUDIT_EVENTS).toEqual({
      CREATED: "hr_expense_claim.created",
      UPDATED: "hr_expense_claim.updated",
      APPROVED: "hr_expense_claim.approved",
      REIMBURSED: "hr_expense_claim.reimbursed",
    })
    expect(EXPENSE_ADVANCE_AUDIT_EVENTS).toEqual({
      CREATED: "hr_advance.created",
      UPDATED: "hr_advance.updated",
      APPROVED: "hr_advance.approved",
    })
    expect(EXPENSE_LOAN_AUDIT_EVENTS).toEqual({
      CREATED: "hr_loan.created",
      UPDATED: "hr_loan.updated",
      APPROVED: "hr_loan.approved",
    })
    expect(EXPENSE_CATEGORY_AUDIT_EVENTS).toEqual({
      CREATED: "hr_expense_category.created",
      UPDATED: "hr_expense_category.updated",
      DELETED: "hr_expense_category.deleted",
    })
  })
})
