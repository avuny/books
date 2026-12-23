import {
  CreateExpenseAdvanceSchema,
  EXPENSE_PURPOSE_MAX_LENGTH,
  EXPENSE_PURPOSE_MIN_LENGTH,
  UpdateExpenseAdvanceSchema,
  type CreateExpenseAdvanceInput,
  type ExpenseAdvanceDto,
  type UpdateExpenseAdvanceInput,
} from "@avuny/contracts"
import { z } from "zod"

import { currencyDigits, fromMinorUnits, toMinorUnits } from "../lib/index.js"
import type { ExpensesFormValidationStrings } from "./expenses-form-validation.js"

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const CURRENCY_PATTERN = /^[A-Z]{3}$/
const DECIMAL_PATTERN = /^\d+(\.\d+)?$/

/**
 * Advance form. The amount is a decimal major-unit string; the payload
 * builder converts it to a minor-unit string and re-validates against
 * the contract schema (sales-order payload pattern).
 */
export const createExpenseAdvanceFormSchema = (
  validation: ExpensesFormValidationStrings
) =>
  z
    .object({
      employeeId: z.string(),
      amount: z.string(),
      currency: z.string(),
      purpose: z.string(),
    })
    .superRefine((values, ctx) => {
      if (!UUID_PATTERN.test(values.employeeId)) {
        ctx.addIssue({
          code: "custom",
          message: validation.employeeRequired,
          path: ["employeeId"],
        })
      }
      if (!CURRENCY_PATTERN.test(values.currency)) {
        ctx.addIssue({
          code: "custom",
          message: validation.currencyCode,
          path: ["currency"],
        })
      }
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
      if (
        values.purpose.trim().length < EXPENSE_PURPOSE_MIN_LENGTH ||
        values.purpose.trim().length > EXPENSE_PURPOSE_MAX_LENGTH
      ) {
        ctx.addIssue({
          code: "custom",
          message: validation.purposeLength,
          path: ["purpose"],
        })
      }
    })

export type ExpenseAdvanceFormValues = z.infer<
  ReturnType<typeof createExpenseAdvanceFormSchema>
>

export function getCreateExpenseAdvanceDefaults(): ExpenseAdvanceFormValues {
  return { employeeId: "", amount: "", currency: "USD", purpose: "" }
}

export function getUpdateExpenseAdvanceDefaults(
  advance: ExpenseAdvanceDto
): ExpenseAdvanceFormValues {
  return {
    employeeId: advance.employeeId,
    amount: fromMinorUnits(
      advance.amountMinor,
      currencyDigits(advance.currency)
    ),
    currency: advance.currency,
    purpose: advance.purpose,
  }
}

export type BuildExpenseAdvancePayloadResult =
  | { ok: true; data: CreateExpenseAdvanceInput | UpdateExpenseAdvanceInput }
  | { ok: false; message: "invalid-money" | "invalid-input" }

export type CreateExpenseAdvancePayloadResult =
  | { ok: true; data: CreateExpenseAdvanceInput }
  | { ok: false; message: "invalid-money" | "invalid-input" }

export type UpdateExpenseAdvancePayloadResult =
  | { ok: true; data: UpdateExpenseAdvanceInput }
  | { ok: false; message: "invalid-money" | "invalid-input" }

export function buildExpenseAdvancePayload(
  values: ExpenseAdvanceFormValues,
  update: false
): CreateExpenseAdvancePayloadResult
export function buildExpenseAdvancePayload(
  values: ExpenseAdvanceFormValues,
  update: true
): UpdateExpenseAdvancePayloadResult
export function buildExpenseAdvancePayload(
  values: ExpenseAdvanceFormValues,
  update: boolean
): BuildExpenseAdvancePayloadResult {
  const amountMinor = toMinorUnits(
    values.amount.trim(),
    currencyDigits(values.currency)
  )
  if (amountMinor === null) return { ok: false, message: "invalid-money" }
  const input = update
    ? {
        amountMinor,
        currency: values.currency,
        purpose: values.purpose.trim(),
      }
    : {
        employeeId: values.employeeId,
        amountMinor,
        currency: values.currency,
        purpose: values.purpose.trim(),
      }
  const parsed = update
    ? UpdateExpenseAdvanceSchema.safeParse(input)
    : CreateExpenseAdvanceSchema.safeParse(input)
  if (!parsed.success) return { ok: false, message: "invalid-input" }
  return { ok: true, data: parsed.data }
}
