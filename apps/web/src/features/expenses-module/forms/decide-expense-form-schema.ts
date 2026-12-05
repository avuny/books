import { EXPENSE_DECISION_NOTE_MAX_LENGTH } from "@avuny/contracts"
import { z } from "zod"

/**
 * Decide form: approve or reject a claim, advance or loan, with an
 * optional note. A rejection logs `hr_expense_claim.updated` (D-EXP-2);
 * there is no `rejected` event.
 */
export const decideExpenseFormSchema = z.object({
  decision: z.enum(["APPROVED", "REJECTED"]),
  note: z
    .string()
    .trim()
    .max(
      EXPENSE_DECISION_NOTE_MAX_LENGTH,
      `Note must be at most ${EXPENSE_DECISION_NOTE_MAX_LENGTH} characters`,
    )
    .optional(),
})

export type DecideExpenseFormValues = z.infer<typeof decideExpenseFormSchema>

export function getDecideExpenseDefaults(
  decision: "APPROVED" | "REJECTED",
): DecideExpenseFormValues {
  return { decision, note: "" }
}
