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
 * Two states refuse, and they refuse differently because they are different products:
 * - `restricted` is a money state. The refusal is **402** with a machine-readable `upgrade`
 *   payload, because the customer can fix it themselves by paying (#2140 criterion 3).
 * - `suspended` is an abuse action a platform admin took on the organization. The refusal is
 *   **403** with its own code and its own words: the restricted message promises that renewing
 *   restores access, which would be false here, and there is nothing for the tenant to buy.
 *   Reads, export and `/billing/…` stay open for a suspended organization on purpose — locking a
 *   tenant out of its own data turns a fraud response into a hostage situation, and if the abuse
 *   is serious enough to justify that, it is serious enough to justify a human telling them.
 *
 * A failed snapshot read **fails closed for writes** (#2140 criterion 2): 503 with
 * `ENTITLEMENT_UNAVAILABLE`, never the 402, because an error must never tell the customer to do
 * something that will not help. The read is only attempted for a request carrying a verifiable
 * access token, the same guard the module gate uses (#2004): a request that will fail its own
 * authentication is left to answer 401, so this gate is not an unauthenticated way to drive
 * entitlement reads — and, now that it fails closed, not a way to drive 503s either.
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

/**
 * The one 402 body for a restricted write, so every refusal reads the same. 402 rather than 403
 * because this refusal has a fix the caller can buy, and `upgrade` is what lets a client offer it
 * without hard-coding a route (#2140 criterion 3).
 */
export function subscriptionAccessRestricted(
  c: { json: (body: unknown, status: 402) => Response },
  orgId: string
): Response {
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
      upgrade: { path: "/billing", orgId },
    },
    402
  )
}

/**
 * The one 403 body for a suspended organization. Not 402 and not the restricted message: there is
 * nothing to renew, and telling a suspended tenant to pay would be false.
 */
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
        "This organization is suspended, so creating or changing records is " +
          "refused. You can still view and export your data. Contact support " +
          "to resolve it."
      ),
    },
    403
  )
}

/**
 * The one 503 body for an access state the gate could not determine. Retry-shaped on purpose: a
 * failed entitlement read is not a subscription problem, and a 402 here would send a paying
 * customer to a checkout that cannot fix it (#2140 criterion 2).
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
        "This organization's access state could not be determined just now, " +
          "so the change was not saved. Try again in a moment."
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
    if (!isAuthenticated(c)) return next()
    let accessState: string
    try {
      // The request-time state, not the stored snapshot (#2239): a sweep that has not run yet
      // leaves `full` in the snapshot while the subscription row already says the trial ended.
      accessState = await port.accessStateForRequest(orgId)
    } catch {
      return entitlementUnavailable(c)
    }
    if (accessState === "restricted") return subscriptionAccessRestricted(c, orgId)
    if (accessState === "suspended") return organizationAccessSuspended(c)
    return next()
  }
}
