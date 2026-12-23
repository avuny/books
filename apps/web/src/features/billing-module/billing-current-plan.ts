/**
 * Whether a plan card is the organisation's current, paid plan (#1924).
 *
 * Only a paid, running subscription makes its card current: `active`, or
 * `canceling` while access continues to the period end. Every other state
 * keeps its buy buttons, because buying is how the organisation gets back:
 * a lapsed or cancelled plan (`canceled`/`expired`) renews through the
 * transfer path, a trial converts by paying, a `created` checkout is still
 * unpaid, and a `past_due` plan recovers by paying again. Hiding the buttons
 * on plan identity alone would remove the lapsed organisation's way back.
 */
export function isCurrentPaidPlan(
  subscription: { planId: string; status: string } | null | undefined,
  planId: string
): boolean {
  if (!subscription || subscription.planId !== planId) return false
  return subscription.status === "active" || subscription.status === "canceling"
}
