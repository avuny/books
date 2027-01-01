import { describe, expect, it, vi } from "vitest"
import { renderToString } from "react-dom/server"

import { resources } from "../../i18n/resources"

/**
 * #1922: a lapsed trial restricts the account and told nobody. The banner simply disappeared,
 * because `status: "canceled"` had no branch - and a bare `canceled` branch would have been wrong
 * for half the cases: a cancelled paid plan on a small organisation is not read only.
 */
const state = vi.hoisted(() => ({
  sub: null as unknown,
  organizationStatus: undefined as string | undefined,
}))

vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key: string) => key,
    i18n: { language: "en", dir: () => "ltr" },
  }),
}))

vi.mock("./billing-api", () => ({
  useBillingSubscription: () => state.sub,
  useOrganizationStatus: () => state.organizationStatus,
}))

vi.mock("@tanstack/react-router", () => ({
  Link: ({ children }: { children: unknown }) => children,
}))

import {
  BillingBanner,
  planNotice,
  type SubscriptionNoticeInput,
} from "./billing-banner"

const sub = (
  over: Partial<SubscriptionNoticeInput> = {}
): SubscriptionNoticeInput => ({
  status: "active",
  currentPeriodEnd: "2026-12-31T00:00:00.000Z",
  trialEndsAt: null,
  trialLapsedAt: null,
  graceEndsAt: null,
  cancelAtPeriodEnd: false,
  ...over,
})

const NOW = new Date("2026-12-20T00:00:00.000Z").getTime()

describe("plan notice", () => {
  it("says the trial ended, and that the organisation is read-only, for a lapsed trial", () => {
    const notice = planNotice(
      sub({
        status: "canceled",
        trialEndsAt: "2026-12-15T00:00:00.000Z",
        trialLapsedAt: "2026-12-15T00:00:00.000Z",
      }),
      NOW
    )
    expect(notice).toMatchObject({
      key: "trialEnded",
      tone: "warn",
      renew: true,
    })
  })

  it("does not claim read-only for a cancelled plan that never was a trial", () => {
    const notice = planNotice(
      sub({ status: "canceled", trialEndsAt: null, trialLapsedAt: null }),
      NOW
    )
    // Read only only above the default plan (subscription-machine.ts:253-256), so the sentence is
    // about the plan ending, not about writes being refused.
    expect(notice).toMatchObject({ key: "planEnded", renew: true })
    expect(notice?.key).not.toBe("trialEnded")
  })

  it("treats an expired subscription the same way as a cancelled one", () => {
    expect(
      planNotice(sub({ status: "expired", trialLapsedAt: null }), NOW)
    ).toMatchObject({ key: "planEnded" })
    expect(
      planNotice(
        sub({ status: "expired", trialLapsedAt: "2026-12-15T00:00:00.000Z" }),
        NOW
      )
    ).toMatchObject({ key: "trialEnded" })
  })

  it("keeps the states the banner already carried", () => {
    expect(
      planNotice(
        sub({ status: "past_due", graceEndsAt: "2026-12-22T00:00:00.000Z" }),
        NOW
      )
    ).toMatchObject({
      key: "pastDueUntil",
      tone: "warn",
      date: "2026-12-22T00:00:00.000Z",
    })
    expect(planNotice(sub({ status: "past_due" }), NOW)).toMatchObject({
      key: "pastDue",
    })
    expect(planNotice(sub({ status: "canceling" }), NOW)).toMatchObject({
      key: "canceling",
    })
    expect(
      planNotice(
        sub({ status: "trialing", trialEndsAt: "2026-12-22T00:00:00.000Z" }),
        NOW
      )
    ).toMatchObject({
      key: "trialEnds",
    })
  })

  it("stays quiet when there is nothing to say", () => {
    expect(planNotice(sub(), NOW)).toBeNull()
    expect(planNotice(sub({ status: "created" }), NOW)).toBeNull()
    // A trial with more than the notice window left is not a notice.
    expect(
      planNotice(
        sub({ status: "trialing", trialEndsAt: "2027-01-20T00:00:00.000Z" }),
        NOW
      )
    ).toBeNull()
  })

  it("says suspended, with no renew action, for a suspended organisation whose trial also lapsed (#2268)", () => {
    // The QA shape: suspended by a platform admin, subscription canceled with `trialLapsedAt`
    // set. Suspension outranks the lapse (the #2265 precedence), so the banner must not tell
    // the admin to renew: renewing does not lift a suspension.
    const notice = planNotice(
      sub({
        status: "canceled",
        trialEndsAt: "2026-12-15T00:00:00.000Z",
        trialLapsedAt: "2026-12-15T00:00:00.000Z",
      }),
      NOW,
      "suspended"
    )
    expect(notice).toMatchObject({ key: "suspended", tone: "warn", renew: false })
    expect(notice?.key).not.toBe("trialEnded")
  })

  it("keeps the lapsed sentence for a merely lapsed, active organisation (#2268 control)", () => {
    expect(
      planNotice(
        sub({
          status: "canceled",
          trialLapsedAt: "2026-12-15T00:00:00.000Z",
        }),
        NOW,
        "active"
      )
    ).toMatchObject({ key: "trialEnded", renew: true })
  })

  it("says suspended even with no subscription to read (#2268)", () => {
    expect(planNotice(null, NOW, "suspended")).toMatchObject({
      key: "suspended",
      renew: false,
    })
    expect(planNotice(null, NOW, "active")).toBeNull()
    expect(planNotice(null, NOW)).toBeNull()
  })

  it("prefers the lapsed sentence over the cancel-at-period-end one", () => {
    expect(
      planNotice(
        sub({
          status: "canceled",
          cancelAtPeriodEnd: true,
          trialLapsedAt: null,
        }),
        NOW
      )
    ).toMatchObject({
      key: "planEnded",
    })
  })
})

describe("the banner as it renders", () => {
  it("draws the lapsed-trial sentence and a renew link", () => {
    state.sub = sub({
      status: "canceled",
      trialLapsedAt: "2026-12-15T00:00:00.000Z",
    })
    const html = renderToString(<BillingBanner orgId="org-1" />)
    expect(html).toContain("billing.banner.trialEnded")
    expect(html).toContain("billing.banner.renew")
    expect(html).not.toContain("billing.banner.open")
  })

  it("draws the suspended sentence and no billing link for a suspended, lapsed organisation (#2268)", () => {
    state.sub = sub({
      status: "canceled",
      trialLapsedAt: "2026-12-15T00:00:00.000Z",
    })
    state.organizationStatus = "suspended"
    const html = renderToString(<BillingBanner orgId="org-1" />)
    expect(html).toContain("billing.banner.suspended")
    expect(html).not.toContain("billing.banner.trialEnded")
    expect(html).not.toContain("billing.banner.renew")
    expect(html).not.toContain("billing.banner.open")
    state.organizationStatus = undefined
  })

  it("draws nothing for a healthy subscription", () => {
    state.sub = sub()
    expect(renderToString(<BillingBanner orgId="org-1" />)).toBe("")
  })

  it("draws nothing when there is no subscription at all", () => {
    state.sub = null
    expect(renderToString(<BillingBanner orgId="org-1" />)).toBe("")
  })

  it("has the copy both locales need", () => {
    for (const locale of ["en", "ar"] as const) {
      const banner = resources[locale]["organization"].billing.banner as Record<
        string,
        string
      >
      expect(banner.suspended).toBeTruthy()
      expect(banner.trialEnded).toBeTruthy()
      expect(banner.planEnded).toBeTruthy()
      expect(banner.renew).toBeTruthy()
    }
    expect(resources.en.organization.billing.banner.trialEnded).toMatch(
      /read-only/i
    )
    expect(resources.en.organization.billing.banner.suspended).toMatch(
      /contact support/i
    )
    expect(resources.en.organization.billing.banner.suspended).not.toMatch(
      /renew/i
    )
  })

  it("has localised organisation status chip copy in both locales (#2268)", () => {
    for (const locale of ["en", "ar"] as const) {
      const status = resources[locale]["organization"].update.status as Record<
        string,
        string
      >
      expect(status.active).toBeTruthy()
      expect(status.suspended).toBeTruthy()
      expect(status.closed).toBeTruthy()
    }
    // The chip beside the slug rendered the raw status value, so Arabic showed "Suspended".
    expect(resources.ar.organization.update.status.suspended).not.toBe(
      "Suspended"
    )
  })
})
