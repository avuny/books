import {
  EXPENSE_DESCRIPTION_MAX_LENGTH,
  EXPENSE_DESCRIPTION_MIN_LENGTH,
  SettleExpenseAdvanceSchema,
  type SettleExpenseAdvanceInput,
} from "@avuny/contracts"
import { z } from "zod"

import { currencyDigits, toMinorUnits } from "../lib/index.js"
import type { ExpensesFormValidationStrings } from "./expenses-form-validation.js"

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/
const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const DECIMAL_PATTERN = /^\d+(\.\d+)?$/

function isValidDate(value: string) {
  if (!DATE_PATTERN.test(value)) return false
  const [y, m, d] = value.split("-").map(Number)
  const parsed = new Date(Date.UTC(y, m - 1, d))
  return (
    parsed.getUTCFullYear() === y &&
    parsed.getUTCMonth() === m - 1 &&
    parsed.getUTCDate() === d
  )
}

/**
 * Settle form: settle part or all of a given advance against an expense
 * category. The amount is a decimal major-unit string; the payload
 * builder converts it and re-validates against the contract schema.
 * The advance currency is fixed (shown, not editable).
 */
export const createSettleExpenseAdvanceFormSchema = (
  validation: ExpensesFormValidationStrings
) =>
  z
    .object({
      amount: z.string(),
      categoryId: z.string(),
      expenseDate: z.string(),
      description: z.string(),
      currency: z.string(),
    })
    .superRefine((values, ctx) => {
      const digits = currencyDigits(values.currency)
      if (!DECIMAL_PATTERN.test(values.amount.trim())) {
        ctx.addIssue({
          code: "custom",
          message: validation.amountNumber,
          path: ["amount"],
        })
      } else {
        const fraction = values.amount.trim().split(".")[1] ?? ""
        const minor = toMinorUnits(values.amount.trim(), digits)
        if (fraction.length > digits || minor === null || BigInt(minor) <= 0n) {
          ctx.addIssue({
            code: "custom",
            message: validation.amountPositive,
            path: ["amount"],
          })
        }
      }
      if (!UUID_PATTERN.test(values.categoryId)) {
        ctx.addIssue({
          code: "custom",
          message: validation.categoryRequired,
          path: ["categoryId"],
        })
      }
      if (!isValidDate(values.expenseDate)) {
        ctx.addIssue({
          code: "custom",
          message: validation.dateRequired,
          path: ["expenseDate"],
        })
      }
      if (
        values.description.trim().length < EXPENSE_DESCRIPTION_MIN_LENGTH ||
        values.description.trim().length > EXPENSE_DESCRIPTION_MAX_LENGTH
      ) {
        ctx.addIssue({
          code: "custom",
          message: validation.descriptionLength,
          path: ["description"],
        })
      }
    })

export type SettleExpenseAdvanceFormValues = z.infer<
  ReturnType<typeof createSettleExpenseAdvanceFormSchema>
>

export function getSettleExpenseAdvanceDefaults(
  currency: string
): SettleExpenseAdvanceFormValues {
  return {
    amount: "",
    categoryId: "",
    expenseDate: "",
    description: "",
    currency,
  }
}

export type BuildSettleExpenseAdvancePayloadResult =
  | { ok: true; data: SettleExpenseAdvanceInput }
  | { ok: false; message: "invalid-money" | "invalid-input" }

export function buildSettleExpenseAdvancePayload(
  values: SettleExpenseAdvanceFormValues
): BuildSettleExpenseAdvancePayloadResult {
  const amountMinor = toMinorUnits(
    values.amount.trim(),
    currencyDigits(values.currency)
  )
  if (amountMinor === null) return { ok: false, message: "invalid-money" }
  const parsed = SettleExpenseAdvanceSchema.safeParse({
    amountMinor,
    categoryId: values.categoryId,
    expenseDate: values.expenseDate,
    description: values.description.trim(),
  })
  if (!parsed.success) return { ok: false, message: "invalid-input" }
  return { ok: true, data: parsed.data }
}
