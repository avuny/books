import { z } from "@avuny/zod"

/** Assembly reconciliation invariants (assembly-order SPEC section 10, AC15). */
export const ASSEMBLY_RECONCILIATION_INVARIANT_IDS = ["I1", "I2", "I3", "I4", "I5", "I6"] as const
export type AssemblyReconciliationInvariantId = (typeof ASSEMBLY_RECONCILIATION_INVARIANT_IDS)[number]

/** Offenders listed per invariant. The count is always the full count. */
export const ASSEMBLY_RECONCILIATION_OFFENDER_LIMIT = 50

export const AssemblyReconciliationOffenderSchema = z.object({
  /** The record that breaks the rule (order, consumption, layer or journal entry). */
  ref: z.string(),
  /** Short facts about the difference, for example `{ consumptionValue: "1200", outputValue: "1100" }`. */
  detail: z.record(z.string(), z.string().nullable()),
})
export type AssemblyReconciliationOffender = z.infer<typeof AssemblyReconciliationOffenderSchema>

export const AssemblyReconciliationInvariantResultSchema = z.object({
  id: z.enum(ASSEMBLY_RECONCILIATION_INVARIANT_IDS),
  title: z.string(),
  status: z.enum(["pass", "fail"]),
  offenderCount: z.number().int(),
  offenders: z.array(AssemblyReconciliationOffenderSchema),
  /** Rows the check skips on purpose (for example the layer part of I5 on a weighted average output). Not failures. */
  skippedCount: z.number().int(),
})
export type AssemblyReconciliationInvariantResult = z.infer<typeof AssemblyReconciliationInvariantResultSchema>

export const AssemblyReconciliationResponseSchema = z.object({
  checkedAt: z.string(),
  /** True only when every invariant passes. */
  ok: z.boolean(),
  invariants: z.array(AssemblyReconciliationInvariantResultSchema),
})
export type AssemblyReconciliationResponse = z.infer<typeof AssemblyReconciliationResponseSchema>
