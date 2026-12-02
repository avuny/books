import { isFeatureEffective, getEntitlementSnapshot } from "@avuny/entitlements"
import { and, eq, paymentAccounts, type DB, type Tx } from "@avuny/db"

import { db as defaultDb } from "../../db.js"

export const PAYMENT_ACCOUNTS_FEATURE = "feature.payment_accounts"

/** Events that move money in (default receipt account) or out (default payment account). */
const MONEY_IN = new Set(["customer_payment", "customer_advance"])
const MONEY_OUT = new Set(["supplier_payment", "supplier_advance"])

type PostBusinessEvent = (
  actorId: string | null,
  orgId: string,
  event: any,
  tx?: any
) => Promise<unknown>

/**
 * With feature.payment_accounts effective, a cash or bank settlement that names no account posts
 * to the organization's default account (receipt for money in, payment for money out), not the
 * mapped Cash or Bank account (FEATURES-SPEC 5.2). An explicit `paymentAccountId` is kept.
 * Feature off, or no default set: the event passes through untouched, exactly as before.
 * Wraps the accounting service where a payment module is wired, so those modules do not change.
 */
export function withPaymentAccountDefaults<
  T extends { postBusinessEvent: PostBusinessEvent },
>(accounting: T, database: DB = defaultDb): T {
  return new Proxy(accounting, {
    get(target, prop, receiver) {
      if (prop !== "postBusinessEvent")
        return Reflect.get(target, prop, receiver)
      const wrapped: PostBusinessEvent = async (actorId, orgId, event, tx) => {
        const money = event?.event as string | undefined
        const wantsDefault =
          !event?.paymentAccountId &&
          money !== undefined &&
          (MONEY_IN.has(money) || MONEY_OUT.has(money))
        if (!wantsDefault)
          return target.postBusinessEvent(actorId, orgId, event, tx)
        const conn: DB | Tx = tx ?? database
        const snapshot = await getEntitlementSnapshot(conn, orgId)
        if (!isFeatureEffective(snapshot, PAYMENT_ACCOUNTS_FEATURE).effective)
          return target.postBusinessEvent(actorId, orgId, event, tx)
        const [row] = await conn
          .select({ accountId: paymentAccounts.accountId })
          .from(paymentAccounts)
          .where(
            and(
              eq(paymentAccounts.orgId, orgId),
              MONEY_IN.has(money!)
                ? eq(paymentAccounts.isDefaultReceipt, true)
                : eq(paymentAccounts.isDefaultPayment, true)
            )
          )
        return target.postBusinessEvent(
          actorId,
          orgId,
          row ? { ...event, paymentAccountId: row.accountId } : event,
          tx
        )
      }
      return wrapped
    },
  })
}
