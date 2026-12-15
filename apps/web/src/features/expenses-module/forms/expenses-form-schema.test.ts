import { describe, expect, it } from "vitest"

import {
  expensesTranslationsAr,
  expensesTranslationsEn,
} from "@avuny/contracts/expenses"

import { createDecideExpenseFormSchema } from "./decide-expense-form-schema.js"
import { createExpenseAdvanceFormSchema } from "./expense-advance-form-schema.js"
import { createExpenseCategoryFormSchema } from "./expense-category-form-schema.js"
import { createExpenseClaimFormSchema } from "./expense-claim-form-schema.js"
import { createExpenseLoanFormSchema } from "./expense-loan-form-schema.js"
import type { ExpensesFormValidationStrings } from "./expenses-form-validation.js"
import { createPayoutFormSchema } from "./payout-form-schema.js"
import { createSettleExpenseAdvanceFormSchema } from "./settle-expense-advance-form-schema.js"

/** The locale files are the source of the messages, never literals here. */
const EN: ExpensesFormValidationStrings = expensesTranslationsEn.validation
const AR: ExpensesFormValidationStrings = expensesTranslationsAr.validation

/**
 * Distinct sentinels: if any message surfaces that is not one of these, it
 * is a zod default (or a leftover literal) leaking through.
 */
const SENTINEL: ExpensesFormValidationStrings = {
  employeeRequired: "SENTINEL_EMPLOYEE_REQUIRED",
  currencyCode: "SENTINEL_CURRENCY_CODE",
  amountNumber: "SENTINEL_AMOUNT_NUMBER",
  amountPositive: "SENTINEL_AMOUNT_POSITIVE",
  purposeLength: "SENTINEL_PURPOSE_LENGTH",
  codeLength: "SENTINEL_CODE_LENGTH",
  nameLength: "SENTINEL_NAME_LENGTH",
  descriptionTooLong: "SENTINEL_DESCRIPTION_TOO_LONG",
  mappingKeyTooLong: "SENTINEL_MAPPING_KEY_TOO_LONG",
  thresholdPositive: "SENTINEL_THRESHOLD_POSITIVE",
  categoryRequired: "SENTINEL_CATEGORY_REQUIRED",
  dateRequired: "SENTINEL_DATE_REQUIRED",
  descriptionLength: "SENTINEL_DESCRIPTION_LENGTH",
  lineRequired: "SENTINEL_LINE_REQUIRED",
  linesTooMany: "SENTINEL_LINES_TOO_MANY",
  noteTooLong: "SENTINEL_NOTE_TOO_LONG",
  principalNumber: "SENTINEL_PRINCIPAL_NUMBER",
  principalPositive: "SENTINEL_PRINCIPAL_POSITIVE",
  installmentsWhole: "SENTINEL_INSTALLMENTS_WHOLE",
  installmentsRange: "SENTINEL_INSTALLMENTS_RANGE",
  firstDueDateRequired: "SENTINEL_FIRST_DUE_DATE_REQUIRED",
  paymentAccountId: "SENTINEL_PAYMENT_ACCOUNT_ID",
}

const UUID = "11111111-1111-4111-8111-111111111111"
const LONG = "x".repeat(501)

/** One failing input per schema, exercising every wired message. */
function failingMessages(
  validation: ExpensesFormValidationStrings,
): string[] {
  type AnySchema = {
    safeParse: (v: unknown) => {
      success: boolean
      error?: { issues: { message: string }[] }
    }
  }
  const cases: { schema: AnySchema; values: unknown }[] = [
      {
        schema: createExpenseAdvanceFormSchema(validation),
        values: { employeeId: "", amount: "abc", currency: "US", purpose: "" },
      },
      {
        schema: createExpenseAdvanceFormSchema(validation),
        values: {
          employeeId: UUID,
          amount: "0",
          currency: "USD",
          purpose: "Taxi",
        },
      },
      {
        schema: createExpenseCategoryFormSchema(validation),
        values: {
          code: "",
          nameEn: "",
          nameAr: "",
          descriptionEn: LONG,
          descriptionAr: "",
          expenseMappingKey: "x".repeat(65),
          requiresReceipt: "no",
          approvalThreshold: "0",
        },
      },
      {
        schema: createExpenseClaimFormSchema(validation),
        values: {
          employeeId: "",
          currency: "US",
          lines: [
            { categoryId: "", expenseDate: "", description: "", amount: "x" },
          ],
          note: LONG,
        },
      },
      {
        schema: createExpenseClaimFormSchema(validation),
        values: {
          employeeId: UUID,
          currency: "USD",
          lines: [
            {
              categoryId: UUID,
              expenseDate: "2026-12-01",
              description: "Taxi",
              amount: "0",
            },
          ],
          note: "",
        },
      },
      {
        schema: createExpenseClaimFormSchema(validation),
        values: {
          employeeId: UUID,
          currency: "USD",
          lines: [{ categoryId: "", expenseDate: "", description: "", amount: "" }],
          note: "",
        },
      },
      {
        schema: createExpenseClaimFormSchema(validation),
        values: {
          employeeId: UUID,
          currency: "USD",
          lines: Array.from({ length: 101 }, () => ({
            categoryId: UUID,
            expenseDate: "2026-12-01",
            description: "Taxi",
            amount: "1",
          })),
          note: "",
        },
      },
      {
        schema: createExpenseLoanFormSchema(validation),
        values: {
          employeeId: "",
          principal: "abc",
          currency: "US",
          purpose: "",
          installmentCount: "1.5",
          firstDueDate: "",
        },
      },
      {
        schema: createExpenseLoanFormSchema(validation),
        values: {
          employeeId: UUID,
          principal: "0",
          currency: "USD",
          purpose: "Loan",
          installmentCount: "121",
          firstDueDate: "2027-01-01",
        },
      },
      {
        schema: createPayoutFormSchema(validation),
        values: { method: "BANK", paymentAccountId: "not-an-id" },
      },
      {
        schema: createSettleExpenseAdvanceFormSchema(validation),
        values: {
          amount: "abc",
          categoryId: "",
          expenseDate: "",
          description: "",
          currency: "USD",
        },
      },
      {
        schema: createSettleExpenseAdvanceFormSchema(validation),
        values: {
          amount: "0",
          categoryId: UUID,
          expenseDate: "2026-12-01",
          description: "Taxi",
          currency: "USD",
        },
      },
      {
        schema: createDecideExpenseFormSchema(validation),
        values: { decision: "REJECTED", note: LONG },
      },
    ]
  const messages: string[] = []
  for (const { schema, values } of cases) {
    const result = schema.safeParse(values)
    expect(result.success).toBe(false)
    if (!result.success) {
      for (const issue of result.error.issues) messages.push(issue.message)
    }
  }
  return messages
}

describe("expenses form validation messages (#1176)", () => {
  it("surfaces only the passed-in strings, never a zod default or literal", () => {
    const messages = failingMessages(SENTINEL)
    const allowed = new Set(Object.values(SENTINEL))
    for (const message of messages) {
      expect(allowed.has(message), `leaked message: ${message}`).toBe(true)
    }
    // Every key is exercised by the failing inputs above.
    expect(new Set(messages)).toEqual(allowed)
  })

  it("English messages are the locale file's, byte-identical to before", () => {
    const messages = new Set(failingMessages(EN))
    expect(messages).toEqual(new Set(Object.values(EN)))
    expect(EN.employeeRequired).toBe("Employee is required")
    expect(EN.purposeLength).toBe("Purpose must be 1–500 characters")
    expect(EN.linesTooMany).toBe(
      "Too big: expected array to have <=100 items",
    )
  })

  it("Arabic messages come from the Arabic locale file", () => {
    const messages = new Set(failingMessages(AR))
    expect(messages).toEqual(new Set(Object.values(AR)))
    for (const message of messages) {
      expect(/[\u0600-\u06FF]/.test(message)).toBe(true)
    }
  })

  it("en/ar validation key sets match", () => {
    expect(Object.keys(AR).sort()).toEqual(Object.keys(EN).sort())
  })
})
