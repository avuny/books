import { EntitlementErrorCode } from "@avuny/contracts/entitlement"
import {
  createEntitlementPort,
  type EntitlementPort,
} from "@avuny/entitlements"
import type { MiddlewareHandler } from "hono"

import { db } from "./db.js"
import { entitlementRefusalMessage } from "./entitlement-refusal.js"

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
 * `full` and `grace` pass untouched. A failed snapshot read (for example an organization id
 * that does not exist) passes too, so the route's own authentication and organization checks
 * answer it — the same fail-open the module gate uses, for the same reason.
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

export function createAccessGate(
  port: EntitlementPort = createEntitlementPort(db)
): MiddlewareHandler {
  return async (c, next) => {
    const orgId = matchRestrictedWrite(c.req.method, c.req.path)
    if (!orgId) return next()
    let accessState: string
    try {
      accessState = (await port.snapshot(orgId)).accessState
    } catch {
      return next()
    }
    if (accessState !== "restricted") return next()
    return subscriptionAccessRestricted(c)
  }
}
