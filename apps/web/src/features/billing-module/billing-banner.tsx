import { useState } from "react"
import { Link } from "@tanstack/react-router"
import { useTranslation } from "react-i18next"

import { useBillingSubscription } from "./billing-api"

const DAY_MS = 86_400_000
/** Trials show the notice this many days before they end. */
const TRIAL_NOTICE_DAYS = 7

/**
 * A one-line notice above the page when the plan needs attention: a failed payment, a trial that is
 * about to end, or a plan set to end. Hidden for people who cannot read billing, and while loading.
 */
export function BillingBanner({ orgId }: { orgId: string }) {
  const { t, i18n } = useTranslation("organization")
  const language = i18n.resolvedLanguage ?? i18n.language
  const sub = useBillingSubscription(orgId)
  const [now] = useState(() => Date.now())
  if (!sub) return null
  const date = (iso: string | null) =>
    iso ? new Date(iso).toLocaleDateString(language) : ""

  let text: string | null = null
  let tone: "warn" | "info" = "info"
  if (sub.status === "past_due") {
    text = sub.graceEndsAt
      ? t("billing.banner.pastDueUntil", { date: date(sub.graceEndsAt) })
      : t("billing.banner.pastDue")
    tone = "warn"
  } else if (sub.status === "canceling" || sub.cancelAtPeriodEnd) {
    text = t("billing.banner.canceling", { date: date(sub.currentPeriodEnd) })
  } else if (sub.status === "trialing" && sub.trialEndsAt) {
    const left = (new Date(sub.trialEndsAt).getTime() - now) / DAY_MS
    if (left <= TRIAL_NOTICE_DAYS)
      text = t("billing.banner.trialEnds", { date: date(sub.trialEndsAt) })
  }
  if (!text) return null

  return (
    <div
      role="status"
      className={
        tone === "warn"
          ? "flex flex-wrap items-center gap-2 border-b bg-destructive/10 px-6 py-2 text-sm text-destructive"
          : "flex flex-wrap items-center gap-2 border-b bg-muted px-6 py-2 text-sm"
      }
    >
      <span>{text}</span>
      <Link
        to="/organization/$orgId/settings/billing"
        params={{ orgId }}
        className="font-medium underline"
      >
        {t("billing.banner.open")}
      </Link>
    </div>
  )
}
