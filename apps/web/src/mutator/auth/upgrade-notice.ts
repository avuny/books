import { toast } from "sonner"

import i18n from "@/i18n/i18n"

/**
 * The upgrade notice for a restricted write (#2140 criterion 3).
 *
 * The API answers **402** with a machine-readable `upgrade` object when a write is refused
 * because the subscription has lapsed. That payload is the contract: the client reads
 * `upgrade.path` rather than hard-coding `/billing`, so the route can move without a web change.
 *
 * `reason` is **reserved and absent** today. The notice does not branch on it, and the type says
 * `reason?: string` so that adding it later changes nothing here. A payload whose shape depends
 * on which commit you are on is worse than a payload missing a field.
 */
export interface UpgradePayload {
  /** Where the customer can pay. Server-provided on purpose. */
  path: string
  /** The organization the refusal is about, so the notice can be scoped to it. */
  orgId?: string
  /** Reserved. Absent today; the notice must not depend on it. */
  reason?: string
}

const RESTRICTED_CODE = "SUBSCRIPTION_ACCESS_RESTRICTED"

/** The one shape this file reads off a failed request. */
interface ErrorLike {
  response?: {
    status?: number
    data?: { code?: string; upgrade?: Partial<UpgradePayload> }
  }
}

/**
 * Is this the restricted-write refusal? Matched on the code, not the status: a 402 from another
 * product would be a different contract, and the code is what the API promises to keep stable.
 */
export function isSubscriptionRestricted(error: unknown): boolean {
  const e = error as ErrorLike | null
  return (
    e?.response?.status === 402 &&
    e.response?.data?.code === RESTRICTED_CODE
  )
}

/** One notice per organization per page life, so a burst of refused writes reads as one message. */
const announced = new Set<string>()

/** Exported for the unit test. */
export function resetUpgradeNotice() {
  announced.clear()
}

export function announceUpgradeRequired(error: unknown): void {
  const upgrade = (error as ErrorLike | null)?.response?.data?.upgrade
  const path = upgrade?.path ?? "/billing"
  const key = upgrade?.orgId ?? path
  if (announced.has(key)) return
  announced.add(key)

  toast.error(i18n.t("billing.restricted", { ns: "common" }), {
    description: i18n.t("billing.restrictedDescription", { ns: "common" }),
    action: {
      label: i18n.t("billing.renew", { ns: "common" }),
      onClick: () => {
        if (typeof window !== "undefined") window.location.assign(path)
      },
    },
  })
}
