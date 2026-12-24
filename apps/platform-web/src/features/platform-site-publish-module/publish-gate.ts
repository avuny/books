import type {
  SitePublishCheck,
  SitePublishIssue,
} from "@avuny/contracts/platform-admin"

/**
 * What the publish button should do once the pre-flight has run (#1028).
 *
 * Publishing runs the check as part of its own path rather than beside it, so the panel never
 * asks for a confirmation on a draft the API would refuse. A clean draft is still not published
 * on one click: the operator confirms what changes, which is the page count and the hash moving
 * from the live version to the one this publish would write.
 */
export type PublishGateState =
  | { kind: "issues"; issues: SitePublishIssue[] }
  | {
      kind: "confirm"
      contentHash: string
      pageCount: number
      liveHash: string | null
      /** True when publishing would write the same hash that is already live: a no-op. */
      unchanged: boolean
    }

export function publishGateState(check: SitePublishCheck): PublishGateState {
  if (check.issues.length > 0) return { kind: "issues", issues: check.issues }
  return {
    kind: "confirm",
    contentHash: check.contentHash,
    pageCount: check.pageCount,
    // From the answer, not from the panel's version list: that list can still be loading when the
    // operator clicks, and the confirmation then claimed nothing was live on a published site.
    liveHash: check.liveContentHash,
    unchanged:
      check.liveContentHash !== null &&
      check.liveContentHash === check.contentHash,
  }
}

/**
 * What a pre-flight response means for the panel.
 *
 * A 2xx with no body is not a clean draft: building a confirmation from nothing would name no
 * pages and no hash and still publish, so it is an error here rather than an empty confirmation
 * (#1028 review).
 */
export type CheckOutcome = { kind: "error" } | PublishGateState

export function checkOutcome(data: SitePublishCheck | undefined): CheckOutcome {
  if (!data) return { kind: "error" }
  return publishGateState(data)
}
