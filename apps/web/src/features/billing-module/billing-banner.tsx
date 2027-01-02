import { useState } from "react"
import { Link } from "@tanstack/react-router"
import { useTranslation } from "react-i18next"

import { useBillingSubscription, useOrganizationStatus } from "./billing-api"

const DAY_MS = 86_400_000
/** Trials show the notice this many days before they end. */
const TRIAL_NOTICE_DAYS = 7

/** The subscription fields this notice reads; `null` when the organisation has none. */
export type SubscriptionNoticeInput = {
  status: string
  currentPeriodEnd: string | null
  trialEndsAt: string | null
  trialLapsedAt: string | null
  graceEndsAt: string | null
  cancelAtPeriodEnd: boolean
}

export type PlanNotice = {
  /** Which sentence the banner says. The copy keys are `billing.banner.<key>`. */
  key:
    | "suspended"
    | "pastDue"
    | "pastDueUntil"
    | "canceling"
    | "trialEnds"
    | "trialEnded"
    | "planEnded"
  tone: "warn" | "info"
  /** The date the sentence interpolates, when it has one. */
  date: string | null
  /** The link reads "renew" rather than "open billing": the plan is over, so the act is a renewal. */
  renew: boolean
}

/**
 * What the shell says about the plan (#1922), with suspension outranking every subscription state
 * (#2268). Pure, so every state is tested directly rather than through the banner.
 *
 * Suspension is the organisation status, the same field the server derives the suspended access
 * state from (`deriveAccessState`: suspended first, #2265), so the banner and the write refusal
 * cannot disagree: a suspended organisation whose trial also lapsed is told to contact support,
 * never to renew — renewing does not lift a suspension. The suspended sentence carries no billing
 * action for the same reason.
 *
 * The lapsed branch is why this is a function and not a condition in the component. `status` alone
 * cannot carry the copy: a lapsed trial is read only whatever the organisation's size (#188,
 * `subscription-machine.ts:267`), while a cancelled paid plan is read only only when it exceeds the
 * default plan (`subscription-machine.ts:253-256`). Telling the second one it is read only would be
 * false, and telling the first one nothing is the defect this fixes. `trialLapsedAt` is the field
 * that separates them, and it is the same field the server decides access on.
 */
export function planNotice(
  sub: SubscriptionNoticeInput | null,
  now: number,
  organizationStatus?: string
): PlanNotice | null {
  if (organizationStatus === "suspended")
    return { key: "suspended", tone: "warn", date: null, renew: false }
  if (!sub) return null
  if (sub.status === "past_due")
    return sub.graceEndsAt
      ? {
          key: "pastDueUntil",
          tone: "warn",
          date: sub.graceEndsAt,
          renew: false,
        }
      : { key: "pastDue", tone: "warn", date: null, renew: false }
  // Before `cancelAtPeriodEnd`: a cancelled subscription can still carry that flag, and the plan is
  // already over, so "your plan ends on {date}" would be a promise the past cannot keep.
  if (sub.status === "canceled" || sub.status === "expired")
    return sub.trialLapsedAt
      ? { key: "trialEnded", tone: "warn", date: null, renew: true }
      : { key: "planEnded", tone: "info", date: null, renew: true }
  if (sub.status === "canceling" || sub.cancelAtPeriodEnd)
    return {
      key: "canceling",
      tone: "info",
      date: sub.currentPeriodEnd,
      renew: false,
    }
  if (sub.status === "trialing" && sub.trialEndsAt) {
    const left = (new Date(sub.trialEndsAt).getTime() - now) / DAY_MS
    if (left <= TRIAL_NOTICE_DAYS)
      return {
        key: "trialEnds",
        tone: "info",
        date: sub.trialEndsAt,
        renew: false,
      }
  }
  return null
}

// Literal types, not `string`: `t()` is typed against the resource keys, and a widened map makes the
// call `unknown` and the sentence unrenderable.
const COPY = {
  suspended: "billing.banner.suspended",
  pastDue: "billing.banner.pastDue",
  pastDueUntil: "billing.banner.pastDueUntil",
  canceling: "billing.banner.canceling",
  trialEnds: "billing.banner.trialEnds",
  trialEnded: "billing.banner.trialEnded",
  planEnded: "billing.banner.planEnded",
} as const satisfies Record<PlanNotice["key"], string>

/**
 * A one-line notice above the page when the plan needs attention: a suspended organisation, a
 * failed payment, a trial that is about to end or has ended, a plan set to end, or a plan that is
 * over. The subscription half stays hidden for people who cannot read billing; the suspended
 * sentence needs only the organisation status, because the refusal it names applies to everyone.
 */
export function BillingBanner({ orgId }: { orgId: string }) {
  const { t, i18n } = useTranslation("organization")
  const language = i18n.resolvedLanguage ?? i18n.language
  const sub = useBillingSubscription(orgId)
  const organizationStatus = useOrganizationStatus(orgId)
  const [now] = useState(() => Date.now())
  const notice = planNotice(sub ?? null, now, organizationStatus)
  if (!notice) return null
  const date = (iso: string | null) =>
    iso ? new Date(iso).toLocaleDateString(language) : ""
  const text = notice.date
    ? t(COPY[notice.key], { date: date(notice.date) })
    : t(COPY[notice.key])

  return (
    <div
      role="status"
      className={
        notice.tone === "warn"
          ? "flex flex-wrap items-center gap-2 border-b bg-destructive/10 px-6 py-2 text-sm text-destructive"
          : "flex flex-wrap items-center gap-2 border-b bg-muted px-6 py-2 text-sm"
      }
    >
      <span>{text}</span>
      {notice.key !== "suspended" && (
        <Link
          to="/organization/$orgId/settings/billing"
          params={{ orgId }}
          className="font-medium underline"
        >
          {notice.renew ? t("billing.banner.renew") : t("billing.banner.open")}
        </Link>
      )}
    </div>
  )
}
