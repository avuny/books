import {
  CreateExpenseClaimSchema,
  EXPENSE_CLAIM_LINES_MAX,
  EXPENSE_DESCRIPTION_MAX_LENGTH,
  EXPENSE_DESCRIPTION_MIN_LENGTH,
  EXPENSE_NOTE_MAX_LENGTH,
  UpdateExpenseClaimSchema,
  type CreateExpenseClaimInput,
  type ExpenseClaimDto,
  type UpdateExpenseClaimInput,
} from "@avuny/contracts"
import { z } from "zod"

import { currencyDigits, fromMinorUnits, toMinorUnits } from "../lib/index.js"
import type { ExpensesFormValidationStrings } from "./expenses-form-validation.js"

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/
const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const CURRENCY_PATTERN = /^[A-Z]{3}$/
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

export const expenseClaimLineFormSchema = z.object({
  categoryId: z.string(),
  expenseDate: z.string(),
  description: z.string(),
  amount: z.string(),
})

export type ExpenseClaimLineFormValues = z.infer<
  typeof expenseClaimLineFormSchema
>

export function blankExpenseClaimLine(): ExpenseClaimLineFormValues {
  return { categoryId: "", expenseDate: "", description: "", amount: "" }
}

/**
 * Form-level schema. Lines are validated per line, but a completely blank
 * line is allowed: `LineItems` always keeps one blank trailing row for
 * appending, and blank rows are dropped before the payload is built.
 * The payload builder re-validates the dropped-and-converted input
 * against the contract schema, so the server never sees a blank line.
 */
export const createExpenseClaimFormSchema = (
  validation: ExpensesFormValidationStrings
) =>
  z
    .object({
      employeeId: z.string(),
      currency: z.string(),
      lines: z
        .array(expenseClaimLineFormSchema)
        .max(EXPENSE_CLAIM_LINES_MAX, validation.linesTooMany),
      note: z.string().optional(),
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
      let nonBlank = 0
      values.lines.forEach((line, index) => {
        const blank =
          !line.categoryId &&
          !line.expenseDate &&
          !line.description &&
          !line.amount
        if (blank) return
        nonBlank += 1
        if (!UUID_PATTERN.test(line.categoryId)) {
          ctx.addIssue({
            code: "custom",
            message: validation.categoryRequired,
            path: ["lines", index, "categoryId"],
          })
        }
        if (!isValidDate(line.expenseDate)) {
          ctx.addIssue({
            code: "custom",
            message: validation.dateRequired,
            path: ["lines", index, "expenseDate"],
          })
        }
        if (
          line.description.trim().length < EXPENSE_DESCRIPTION_MIN_LENGTH ||
          line.description.trim().length > EXPENSE_DESCRIPTION_MAX_LENGTH
        ) {
          ctx.addIssue({
            code: "custom",
            message: validation.descriptionLength,
            path: ["lines", index, "description"],
          })
        }
        if (!DECIMAL_PATTERN.test(line.amount.trim())) {
          ctx.addIssue({
            code: "custom",
            message: validation.amountNumber,
            path: ["lines", index, "amount"],
          })
        } else {
          const fraction = line.amount.trim().split(".")[1] ?? ""
          const minor = toMinorUnits(line.amount.trim(), digits)
          if (
            fraction.length > digits ||
            minor === null ||
            BigInt(minor) <= 0n
          ) {
            ctx.addIssue({
              code: "custom",
              message: validation.amountPositive,
              path: ["lines", index, "amount"],
            })
          }
        }
      })
      if (nonBlank === 0) {
        ctx.addIssue({
          code: "custom",
          message: validation.lineRequired,
          path: ["lines"],
        })
      }
      if (
        values.note !== undefined &&
        values.note.trim().length > EXPENSE_NOTE_MAX_LENGTH
      ) {
        ctx.addIssue({
          code: "custom",
          message: validation.noteTooLong,
          path: ["note"],
        })
      }
    })

export type ExpenseClaimFormValues = z.infer<
  ReturnType<typeof createExpenseClaimFormSchema>
>

export function getCreateExpenseClaimDefaults(): ExpenseClaimFormValues {
  return {
    employeeId: "",
    // E2E orgs use USD; D-EXP-8 open: the claim currency is not
    // validated against the org currency.
    currency: "USD",
    lines: [blankExpenseClaimLine()],
    note: "",
  }
}

export function getUpdateExpenseClaimDefaults(
  claim: ExpenseClaimDto
): ExpenseClaimFormValues {
  const digits = currencyDigits(claim.currency)
  return {
    employeeId: claim.employeeId,
    currency: claim.currency,
    lines: claim.lines.map((line) => ({
      categoryId: line.categoryId,
      expenseDate: line.expenseDate,
      description: line.description,
      amount: fromMinorUnits(line.amountMinor, digits),
    })),
    note: claim.note ?? "",
  }
}

export type BuildExpenseClaimPayloadResult =
  | { ok: true; data: CreateExpenseClaimInput | UpdateExpenseClaimInput }
  | { ok: false; message: "invalid-money" | "invalid-input" }

export type CreateExpenseClaimPayloadResult =
  | { ok: true; data: CreateExpenseClaimInput }
  | { ok: false; message: "invalid-money" | "invalid-input" }

export type UpdateExpenseClaimPayloadResult =
  | { ok: true; data: UpdateExpenseClaimInput }
  | { ok: false; message: "invalid-money" | "invalid-input" }

/**
 * Drop blank lines, convert decimal amounts to minor-unit strings, and
 * re-validate against the contract schema (sales-order payload pattern).
 */
export function buildExpenseClaimPayload(
  values: ExpenseClaimFormValues,
  update: false
): CreateExpenseClaimPayloadResult
export function buildExpenseClaimPayload(
  values: ExpenseClaimFormValues,
  update: true
): UpdateExpenseClaimPayloadResult
export function buildExpenseClaimPayload(
  values: ExpenseClaimFormValues,
  update: boolean
): BuildExpenseClaimPayloadResult {
  const digits = currencyDigits(values.currency)
  const lines = []
  for (const line of values.lines) {
    if (
      !line.categoryId &&
      !line.expenseDate &&
      !line.description &&
      !line.amount
    ) {
      continue
    }
    const amountMinor = toMinorUnits(line.amount.trim(), digits)
    if (amountMinor === null) return { ok: false, message: "invalid-money" }
    lines.push({
      categoryId: line.categoryId,
      expenseDate: line.expenseDate,
      description: line.description.trim(),
      amountMinor,
    })
  }
  const input = update
    ? {
        currency: values.currency,
        lines,
        note: values.note?.trim() ? values.note.trim() : null,
      }
    : {
        employeeId: values.employeeId,
        currency: values.currency,
        lines,
        note: values.note?.trim() ? values.note.trim() : null,
      }
  const parsed = update
    ? UpdateExpenseClaimSchema.safeParse(input)
    : CreateExpenseClaimSchema.safeParse(input)
  if (!parsed.success) return { ok: false, message: "invalid-input" }
  return { ok: true, data: parsed.data }
}
