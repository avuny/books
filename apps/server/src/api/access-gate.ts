import { EntitlementErrorCode } from "@avuny/contracts/entitlement"
import {
  createEntitlementPort,
  type EntitlementPort,
} from "@avuny/entitlements"
import type { MiddlewareHandler } from "hono"

import { db } from "./db.js"
import { entitlementRefusalMessage } from "./entitlement-refusal.js"
import { hasVerifiableAccessToken } from "./module-gate.js"

/**
 * Access-state gate (#1087, story #1094). When an organization's subscription has ended, its
 * entitlement snapshot carries `accessState: "restricted"` and the organization is read-only:
 * writes refuse with `SUBSCRIPTION_ACCESS_RESTRICTED`, reads and export keep working, and
 * nothing is deleted. One enforcement point at the tenant API boundary, next to the module
 * gate, instead of a check scattered per route.
 *
 * Classification is by business effect, not HTTP verb (recorded on #1087 before this PR):
 * - Write: POST/PUT/PATCH/DELETE under `/organizations/{orgId}/…`, including data-exchange
 *   imports and sync mutations. Members/roles/invitations and import validate/mapping are
 *   writes too: they change the organization or advance an import.
 * - Read-effect, stays open: GET/HEAD/OPTIONS (no mutating GET exists in the route table);
 *   the data-exchange export POSTs, whose whole effect is producing the customer's file;
 *   `tax/calculate` and `hr/leave/day-count-preview`, pure calculations with no state.
 * - Always open: `/billing/…` (checkout/resume is what restores access), auth/session routes
 *   (no organization id in the path, never matched), and the session `touch` bookkeeping.
 *
 * `full` and `grace` pass untouched.
 *
 * A `suspended` organization (#2140) is refused writes exactly as a restricted one is, with its
 * own code (`ORGANIZATION_ACCESS_SUSPENDED`) and contact-support wording, because suspension is a
 * platform-admin abuse action, not a billing state, and the restricted message's promise that
 * renewing restores access would be false. Reads, export and `/billing/…` stay open for a
 * suspended organization on purpose: locking a tenant out of its own data turns a fraud response
 * into a hostage situation, and nothing here deletes anything.
 *
 * A failed snapshot read fails closed for writes (#2140): the write is refused with 503
 * `ENTITLEMENT_UNAVAILABLE` ("could not determine", never a payment-shaped refusal, because a
 * database hiccup is not something checkout can fix), while reads are never gated here and stay
 * served. The entitlement read itself only happens for a request carrying a verifiable access
 * token, reusing the module gate's guard (#2004): this gate sits above auth, so without it an
 * anonymous caller could drive entitlement reads — and now 503s — at will, in front of the 401
 * the route's own auth answers for free. An unknown organization id therefore answers 503 on a
 * verifiable write; the gate cannot tell it apart from a failed read without a second query on
 * every write, and that trade is worse.
 */

const ORG_PATH = /\/organizations\/([0-9a-f-]{36})(?:\/|$)/i

/** POSTs whose business effect is a read: export production and pure calculations. */
const READ_EFFECT_POSTS: readonly RegExp[] = [
  /\/organizations\/[0-9a-f-]{36}\/data-exchange\/exports\/?$/i,
  /\/organizations\/[0-9a-f-]{36}\/data-exchange\/exports\/sync\/?$/i,
  /\/organizations\/[0-9a-f-]{36}\/data-exchange\/packages\/export\/?$/i,
  /\/organizations\/[0-9a-f-]{36}\/data-exchange\/exports\/[^/]+\/(advance|cancel)\/?$/i,
  /\/organizations\/[0-9a-f-]{36}\/tax\/calculate\/?$/i,
  /\/organizations\/[0-9a-f-]{36}\/hr\/leave\/day-count-preview\/?$/i,
  /\/me\/organizations\/[0-9a-f-]{36}\/touch\/?$/i,
]

/**
 * The organization a request writes to, or null when the request is a read, an export, a
 * billing/session route, or carries no organization id. Exported for the unit test, like
 * `matchWarehouseCreate` in feature-gates.ts.
 */
export function matchRestrictedWrite(
  method: string,
  path: string
): string | null {
  if (method === "GET" || method === "HEAD" || method === "OPTIONS")
    return null
  // Billing is what restores access; it must never be refused by the state it fixes.
  if (/(^|\/)billing(\/|$)/.test(path)) return null
  const orgId = ORG_PATH.exec(path)?.[1]
  if (!orgId) return null
  if (method === "POST" && READ_EFFECT_POSTS.some((re) => re.test(path)))
    return null
  return orgId
}

/** The one 403 body for a restricted write, so every refusal reads the same. */
export function subscriptionAccessRestricted(c: {
  json: (body: unknown, status: 403) => Response
}): Response {
  return c.json(
    {
      success: false as const,
      type: "domain",
      code: EntitlementErrorCode.SUBSCRIPTION_ACCESS_RESTRICTED,
      message: entitlementRefusalMessage(
        EntitlementErrorCode.SUBSCRIPTION_ACCESS_RESTRICTED,
        "This organization's subscription has ended, so it is read-only: " +
          "you can still view and export your data, but creating or changing " +
          "records is refused. Renewing the subscription restores full access."
      ),
    },
    403
  )
}

/** The one 403 body for a suspended write: its own code, never the renew-to-restore words. */
export function organizationAccessSuspended(c: {
  json: (body: unknown, status: 403) => Response
}): Response {
  return c.json(
    {
      success: false as const,
      type: "domain",
      code: EntitlementErrorCode.ORGANIZATION_ACCESS_SUSPENDED,
      message: entitlementRefusalMessage(
        EntitlementErrorCode.ORGANIZATION_ACCESS_SUSPENDED,
        "This organization is suspended, so creating or changing records " +
          "is refused. You can still view and export your data. " +
          "Contact support for help."
      ),
    },
    403
  )
}

/**
 * The one 503 body when the access state could not be read (#2140). Distinct from every
 * subscription refusal: the state is unknown, not ended, so the words say "try again" and
 * never point at a checkout that cannot fix a failed read.
 */
export function entitlementUnavailable(c: {
  json: (body: unknown, status: 503) => Response
}): Response {
  return c.json(
    {
      success: false as const,
      type: "domain",
      code: EntitlementErrorCode.ENTITLEMENT_UNAVAILABLE,
      message: entitlementRefusalMessage(
        EntitlementErrorCode.ENTITLEMENT_UNAVAILABLE,
        "We could not determine this organization's access state, so this " +
          "change was not saved. Please try again."
      ),
    },
    503
  )
}

export function createAccessGate(
  port: EntitlementPort = createEntitlementPort(db),
  isAuthenticated: (c: {
    req: { header: (name: string) => string | undefined }
  }) => boolean = hasVerifiableAccessToken
): MiddlewareHandler {
  return async (c, next) => {
    const orgId = matchRestrictedWrite(c.req.method, c.req.path)
    if (!orgId) return next()
    // Above auth, an unverifiable caller gets the route's own 401 for free; paying an
    // entitlement read first is the amplification the module gate already refuses (#2004).
    if (!isAuthenticated(c)) return next()
    let accessState: string
    try {
      accessState = await port.accessStateForRequest(orgId)
    } catch {
      // Fail closed for writes (#2140): an unreadable state must not let a write through,
      // and must not be dressed up as a subscription problem either.
      return entitlementUnavailable(c)
    }
    if (accessState === "restricted") return subscriptionAccessRestricted(c)
    if (accessState === "suspended") return organizationAccessSuspended(c)
    return next()
  }
}
