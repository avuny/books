/**
 * #1958: which sentence an ended subscription earns, or `null` when it is live.
 *
 * Since #1922 the overview returns the newest dead subscription so the notice can name it, and this
 * page used to treat any non-null subscription as live: a current plan, a "paid until" date in the
 * past, and a Cancel action on something already ended. The test is the one `planNotice` uses, so
 * the page and the shell banner cannot disagree about what "ended" means.
 */
export function endedCopyKey(sub: {
  status: string
  trialLapsedAt: string | null
}): "billing.banner.trialEnded" | "billing.banner.planEnded" | null {
  if (sub.status !== "canceled" && sub.status !== "expired") return null
  return sub.trialLapsedAt
    ? "billing.banner.trialEnded"
    : "billing.banner.planEnded"
}
