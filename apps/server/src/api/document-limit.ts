import { EntitlementErrorCode } from "@avuny/contracts/entitlement"
import { organizations } from "@avuny/db"
import {
  consumeUsage,
  getEntitlementSnapshot,
  limitFromSnapshot,
  monthPeriod,
  releaseUsage,
} from "@avuny/entitlements"
import { eq } from "drizzle-orm"
import type { MiddlewareHandler } from "hono"

import { db as defaultDb } from "./db.js"

/**
 * Issued documents per month (owner decision D8, FEATURES-SPEC 4.2b). One middleware, one list of
 * issuing actions, so no sales or purchasing service changes. When a listed `post` request comes in,
 * the counter for the organization's calendar month goes up by one before the handler runs. Over
 * the plan limit the request is refused with 403 `LIMIT_REACHED` and nothing is posted. If the
 * handler then fails (status 400 or above, or an exception) the count is given back, so only
 * documents that were really issued are counted. A crash between the two steps can leave one
 * count too many; a reconcile job is planned for that (attachments spec section 6 has the same
 * design for bytes).
 *
 * Which document types count is data in this list (owner decision, Khaled, relayed on #479):
 * sales invoices, bills and credit notes when posted, sales and purchase orders when confirmed.
 * Not counted: drafts, quotations, payments, journal entries, deliveries, receipts and other stock
 * documents. A retry of an already issued document fails (4xx) and so is given back, which keeps
 * "once at the first transition". Cancelling or reversing a document does not give the count back.
 */
export const DOCUMENT_LIMIT_KEY = "limit.documents_per_month"

export const ISSUING_ROUTES: readonly RegExp[] = [
  ["sales-invoices", "post"],
  ["sales-credit-notes", "post"],
  ["vendor-bills", "post"],
  ["supplier-credit-notes", "post"],
  ["sales-orders", "confirm"],
  ["purchase-orders", "confirm"],
].map(
  ([seg, action]) =>
    new RegExp(
      `/organizations/([0-9a-f-]{36})/${seg}/[0-9a-f-]{36}/${action}$`,
      "i"
    )
)

export function matchIssuingRoute(method: string, path: string): string | null {
  if (method !== "POST") return null
  for (const re of ISSUING_ROUTES) {
    const m = re.exec(path)
    if (m) return m[1]!
  }
  return null
}

export function createDocumentLimit(
  db: typeof defaultDb = defaultDb,
  now: () => Date = () => new Date()
): MiddlewareHandler {
  return async (c, next) => {
    const orgId = matchIssuingRoute(c.req.method, c.req.path)
    if (!orgId) return next()

    let period: string
    let limit: number | null
    try {
      const [org] = await db
        .select({ timezone: organizations.timezone })
        .from(organizations)
        .where(eq(organizations.id, orgId))
      // Unknown organization: the route's own checks answer it.
      if (!org) return next()
      period = monthPeriod(now(), org.timezone ?? "UTC")
      limit = limitFromSnapshot(
        await getEntitlementSnapshot(db, orgId),
        DOCUMENT_LIMIT_KEY
      )
    } catch {
      return next()
    }

    const used = await consumeUsage(db, {
      orgId,
      key: DOCUMENT_LIMIT_KEY,
      amount: 1,
      limit,
      period,
    })
    if (!used.ok) {
      return c.json(
        {
          success: false as const,
          type: "domain",
          code: EntitlementErrorCode.LIMIT_REACHED,
          message:
            "The monthly limit of issued documents for this plan has been reached.",
          limit: used.limit,
          used: used.used,
        },
        403
      )
    }

    const giveBack = () =>
      releaseUsage(db, { orgId, key: DOCUMENT_LIMIT_KEY, amount: 1, period })
    try {
      await next()
    } catch (err) {
      await giveBack()
      throw err
    }
    if (c.res.status >= 400) await giveBack()
  }
}
