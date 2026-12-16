import type { PosSaleStatus } from "@avuny/contracts"

/**
 * Whether the register may cancel a sale, and what a repeat means (#1613).
 *
 * A cancel reverses the documents a sale already posted, so it is only allowed while the sale has not
 * completed: a COMPLETED sale is reversed through its own invoice and payment, not from the till, and a
 * sale whose documents are already reversed is already over. A second cancel of a CANCELLED sale is a
 * no-op success rather than an error, because a cashier pressing twice must not see a failure.
 */
export type CancelDecision = "CANCEL" | "ALREADY" | "REFUSE"

export function cancelDecision(status: PosSaleStatus): CancelDecision {
  if (status === "CANCELLED") return "ALREADY"
  if (status === "COMPLETED" || status === "COMPENSATED") return "REFUSE"
  return "CANCEL"
}
