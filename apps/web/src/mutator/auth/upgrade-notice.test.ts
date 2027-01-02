import { beforeEach, describe, expect, it, vi } from "vitest"

import {
  announceUpgradeRequired,
  isSubscriptionRestricted,
  resetUpgradeNotice,
} from "./upgrade-notice"

const errorToast = vi.fn()
vi.mock("sonner", () => ({ toast: { error: (...args: unknown[]) => errorToast(...args) } }))
vi.mock("@/i18n/i18n", () => ({
  default: { t: (key: string) => key, resolvedLanguage: "en", language: "en" },
}))

const restricted = (upgrade: Record<string, unknown> = { path: "/billing", orgId: "org-1" }) => ({
  response: {
    status: 402,
    data: { code: "SUBSCRIPTION_ACCESS_RESTRICTED", upgrade },
  },
})

describe("upgrade notice (#2140 criterion 3)", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    resetUpgradeNotice()
  })

  it("recognises the restricted refusal by its code, not by the status alone", () => {
    expect(isSubscriptionRestricted(restricted())).toBe(true)
    // A 402 from another product is a different contract.
    expect(
      isSubscriptionRestricted({ response: { status: 402, data: { code: "SOMETHING_ELSE" } } })
    ).toBe(false)
    expect(
      isSubscriptionRestricted({ response: { status: 403, data: { code: "SUBSCRIPTION_ACCESS_RESTRICTED" } } })
    ).toBe(false)
  })

  it("announces once per organization, not once per refused write", () => {
    announceUpgradeRequired(restricted())
    announceUpgradeRequired(restricted())
    expect(errorToast).toHaveBeenCalledTimes(1)
    // A second organization is its own refusal.
    announceUpgradeRequired(restricted({ path: "/billing", orgId: "org-2" }))
    expect(errorToast).toHaveBeenCalledTimes(2)
  })

  it("reads the route from the payload rather than hard-coding one", () => {
    announceUpgradeRequired(restricted({ path: "/plans/upgrade", orgId: "org-1" }))
    const options = errorToast.mock.calls[0]![1] as { action: { onClick: () => void } }
    const assign = vi.fn()
    vi.stubGlobal("window", { location: { assign } })
    options.action.onClick()
    expect(assign).toHaveBeenCalledWith("/plans/upgrade")
    vi.unstubAllGlobals()
  })

  it("still announces when the payload carries no upgrade object", () => {
    // A server older than the payload must not turn a refusal into silence.
    announceUpgradeRequired({ response: { status: 402, data: { code: "SUBSCRIPTION_ACCESS_RESTRICTED" } } })
    expect(errorToast).toHaveBeenCalledTimes(1)
  })
})
