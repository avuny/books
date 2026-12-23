import { EXPENSE_DECISION_NOTE_MAX_LENGTH } from "@avuny/contracts"
import { z } from "zod"

import type { ExpensesFormValidationStrings } from "./expenses-form-validation.js"

/**
 * Decide form: approve or reject a claim, advance or loan, with an
 * optional note. A rejection logs `hr_expense_claim.updated` (D-EXP-2);
 * there is no `rejected` event.
 */
export const createDecideExpenseFormSchema = (
  validation: ExpensesFormValidationStrings
) =>
  z.object({
    decision: z.enum(["APPROVED", "REJECTED"]),
    note: z
      .string()
      .trim()
      .max(EXPENSE_DECISION_NOTE_MAX_LENGTH, validation.noteTooLong)
      .optional(),
  })

export type DecideExpenseFormValues = z.infer<
  ReturnType<typeof createDecideExpenseFormSchema>
>

export function getDecideExpenseDefaults(
  decision: "APPROVED" | "REJECTED"
): DecideExpenseFormValues {
  return { decision, note: "" }
}
