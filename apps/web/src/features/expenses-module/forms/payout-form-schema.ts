import { z } from "zod"

import type { ExpensesFormValidationStrings } from "./expenses-form-validation.js"

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/**
 * Payout form shared by give (advance), reimburse (claim), disburse
 * (loan) and recover (advance). PAYROLL is not offered: the server
 * refuses it until #469 (payroll) merges (AC4 open item).
 */
export const createPayoutFormSchema = (
  validation: ExpensesFormValidationStrings
) =>
  z
    .object({
      method: z.enum(["CASH", "BANK"]),
      paymentAccountId: z.string().optional(),
    })
    .superRefine((values, ctx) => {
      if (
        values.paymentAccountId !== undefined &&
        values.paymentAccountId.trim() !== "" &&
        !UUID_PATTERN.test(values.paymentAccountId.trim())
      ) {
        ctx.addIssue({
          code: "custom",
          message: validation.paymentAccountId,
          path: ["paymentAccountId"],
        })
      }
    })

export type PayoutFormValues = z.infer<
  ReturnType<typeof createPayoutFormSchema>
>

export function getPayoutDefaults(): PayoutFormValues {
  return { method: "CASH", paymentAccountId: "" }
}

export function toPayoutInput(values: PayoutFormValues): {
  method: "CASH" | "BANK"
  paymentAccountId?: string
} {
  return {
    method: values.method,
    paymentAccountId: values.paymentAccountId?.trim()
      ? values.paymentAccountId.trim()
      : undefined,
  }
}
