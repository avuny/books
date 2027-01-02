/**
 * #2253: what Plan and billing says about a trial, or `null` when there is no trial to name.
 *
 * The overview already returns `status` and `trialEndsAt`; the page rendered neither, so a new
 * organisation on a Pro trial showed only the plan name and the trial half of #1093 criterion 1
 * could not be photographed. Only `trialing` earns the trial line: every other status already has
 * its own sentence on this page (paid-until, ends-on, the ended sentence) or in the shell banner,
 * and inventing copy for them here would let the page and the banner disagree.
 */
export function trialLine(sub: {
  status: string
  trialEndsAt: string | null
}): { endsAt: string | null } | null {
  if (sub.status !== "trialing") return null
  return { endsAt: sub.trialEndsAt }
}
