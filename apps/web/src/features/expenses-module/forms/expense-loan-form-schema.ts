import {
  CreateExpenseLoanSchema,
  EXPENSE_LOAN_INSTALLMENTS_MAX,
  EXPENSE_LOAN_INSTALLMENTS_MIN,
  EXPENSE_PURPOSE_MAX_LENGTH,
  EXPENSE_PURPOSE_MIN_LENGTH,
  UpdateExpenseLoanSchema,
  type CreateExpenseLoanInput,
  type ExpenseLoanDto,
  type UpdateExpenseLoanInput,
} from "@avuny/contracts"
import { z } from "zod"

import { currencyDigits, fromMinorUnits, toMinorUnits } from "../lib/index.js"

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/
const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const CURRENCY_PATTERN = /^[A-Z]{3}$/
const DECIMAL_PATTERN = /^\d+(\.\d+)?$/
const INTEGER_PATTERN = /^\d+$/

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
 * Loan form. Principal is a decimal major-unit string; the payload
 * builder converts it to a minor-unit string and re-validates against
 * the contract schema (sales-order payload pattern).
 */
export const expenseLoanFormSchema = z
  .object({
    employeeId: z.string(),
    principal: z.string(),
    currency: z.string(),
    purpose: z.string(),
    installmentCount: z.string(),
    firstDueDate: z.string(),
  })
  .superRefine((values, ctx) => {
    if (!UUID_PATTERN.test(values.employeeId)) {
      ctx.addIssue({
        code: "custom",
        message: "Employee is required",
        path: ["employeeId"],
      })
    }
    if (!CURRENCY_PATTERN.test(values.currency)) {
      ctx.addIssue({
        code: "custom",
        message: "Currency must be a 3-letter code",
        path: ["currency"],
      })
    }
    const digits = currencyDigits(values.currency)
    if (!DECIMAL_PATTERN.test(values.principal.trim())) {
      ctx.addIssue({
        code: "custom",
        message: "Principal must be a number",
        path: ["principal"],
      })
    } else {
      const fraction = values.principal.trim().split(".")[1] ?? ""
      const minor = toMinorUnits(values.principal.trim(), digits)
      if (fraction.length > digits || minor === null || BigInt(minor) <= 0n) {
        ctx.addIssue({
          code: "custom",
          message: "Principal must be greater than zero",
          path: ["principal"],
        })
      }
    }
    if (
      values.purpose.trim().length < EXPENSE_PURPOSE_MIN_LENGTH ||
      values.purpose.trim().length > EXPENSE_PURPOSE_MAX_LENGTH
    ) {
      ctx.addIssue({
        code: "custom",
        message: `Purpose must be ${EXPENSE_PURPOSE_MIN_LENGTH}–${EXPENSE_PURPOSE_MAX_LENGTH} characters`,
        path: ["purpose"],
      })
    }
    if (!INTEGER_PATTERN.test(values.installmentCount.trim())) {
      ctx.addIssue({
        code: "custom",
        message: "Installments must be a whole number",
        path: ["installmentCount"],
      })
    } else {
      const count = Number(values.installmentCount.trim())
      if (
        count < EXPENSE_LOAN_INSTALLMENTS_MIN ||
        count > EXPENSE_LOAN_INSTALLMENTS_MAX
      ) {
        ctx.addIssue({
          code: "custom",
          message: `Installments must be ${EXPENSE_LOAN_INSTALLMENTS_MIN}–${EXPENSE_LOAN_INSTALLMENTS_MAX}`,
          path: ["installmentCount"],
        })
      }
    }
    if (!isValidDate(values.firstDueDate)) {
      ctx.addIssue({
        code: "custom",
        message: "First due date is required",
        path: ["firstDueDate"],
      })
    }
  })

export type ExpenseLoanFormValues = z.infer<typeof expenseLoanFormSchema>

export function getCreateExpenseLoanDefaults(): ExpenseLoanFormValues {
  return {
    employeeId: "",
    principal: "",
    currency: "USD",
    purpose: "",
    installmentCount: "12",
    firstDueDate: "",
  }
}

export function getUpdateExpenseLoanDefaults(
  loan: ExpenseLoanDto,
): ExpenseLoanFormValues {
  return {
    employeeId: loan.employeeId,
    principal: fromMinorUnits(
      loan.principalMinor,
      currencyDigits(loan.currency),
    ),
    currency: loan.currency,
    purpose: loan.purpose,
    installmentCount: String(loan.installmentCount),
    firstDueDate: loan.firstDueDate,
  }
}

export type BuildExpenseLoanPayloadResult =
  | { ok: true; data: CreateExpenseLoanInput | UpdateExpenseLoanInput }
  | { ok: false; message: "invalid-money" | "invalid-input" }

export type CreateExpenseLoanPayloadResult =
  | { ok: true; data: CreateExpenseLoanInput }
  | { ok: false; message: "invalid-money" | "invalid-input" }

export type UpdateExpenseLoanPayloadResult =
  | { ok: true; data: UpdateExpenseLoanInput }
  | { ok: false; message: "invalid-money" | "invalid-input" }

export function buildExpenseLoanPayload(
  values: ExpenseLoanFormValues,
  update: false,
): CreateExpenseLoanPayloadResult
export function buildExpenseLoanPayload(
  values: ExpenseLoanFormValues,
  update: true,
): UpdateExpenseLoanPayloadResult
export function buildExpenseLoanPayload(
  values: ExpenseLoanFormValues,
  update: boolean,
): BuildExpenseLoanPayloadResult {
  const principalMinor = toMinorUnits(
    values.principal.trim(),
    currencyDigits(values.currency),
  )
  if (principalMinor === null) return { ok: false, message: "invalid-money" }
  const installmentCount = Number(values.installmentCount.trim())
  const input = update
    ? {
        principalMinor,
        currency: values.currency,
        purpose: values.purpose.trim(),
        installmentCount,
        firstDueDate: values.firstDueDate,
      }
    : {
        employeeId: values.employeeId,
        principalMinor,
        currency: values.currency,
        purpose: values.purpose.trim(),
        installmentCount,
        firstDueDate: values.firstDueDate,
      }
  const parsed = update
    ? UpdateExpenseLoanSchema.safeParse(input)
    : CreateExpenseLoanSchema.safeParse(input)
  if (!parsed.success) return { ok: false, message: "invalid-input" }
  return { ok: true, data: parsed.data }
}
