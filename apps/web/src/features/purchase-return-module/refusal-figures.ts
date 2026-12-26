import type { PurchaseReturnRefusal } from "./types"

/**
 * Which quantity a refusal shows, and what to call it (#1652).
 *
 * The server sends the figures it decided the refusal on, so nothing here is computed from a second call: the
 * screen shows what was enforced. Kept out of the dialog so the choice can be tested without a browser and
 * lives in one place.
 */
export type RefusalFigures =
  | { kind: "against"; remaining: string }
  | { kind: "both"; billed: string; unbilled: string }
  | { kind: "unbilledOnly"; unbilled: string }

export function refusalFigures(
  refusal: PurchaseReturnRefusal,
  code?: string
): RefusalFigures {
  const billed = refusal.billedRemainingBaseQty
  const unbilled = refusal.unbilledRemainingBaseQty
  if (code === "PURCHASE_RETURN_LINE_PARTLY_BILLED")
    return { kind: "both", billed, unbilled }
  // Asked to return against billed goods while nothing billed is posted: the number that helps is the unbilled one.
  if (refusal.against === "BILLED" && Number(billed) === 0)
    return { kind: "unbilledOnly", unbilled }
  return {
    kind: "against",
    remaining: refusal.against === "BILLED" ? billed : unbilled,
  }
}
