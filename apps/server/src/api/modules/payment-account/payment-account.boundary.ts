import { isFeatureEffective, getEntitlementSnapshot } from "@avuny/entitlements"
import { accounts, and, eq, paymentAccounts, type DB, type Tx } from "@avuny/db"
import type { PaymentAccountKind } from "@avuny/contracts"

import { db as defaultDb } from "../../db.js"

export const PAYMENT_ACCOUNTS_FEATURE = "feature.payment_accounts"

/**
 * The one shared payment-account boundary (F1, issue #669, organisation-wide slice).
 *
 * Every money-collecting / money-paying module resolves its settlement account here instead of
 * through a per-module adapter: an explicit ledger account is validated, otherwise the
 * organisation default for the direction is used when feature.payment_accounts is effective,
 * otherwise the caller falls back to the legacy CASH/BANK mapping in accounting core.
 *
 * Branch-restricted availability is deliberately not modelled here: it depends on Branches
 * B1-B3 (#658-#660), which are not merged. Accounts resolved here are organisation-wide/shared.
 *
 * Kinds: `cash` settles method `cash`, `bank` settles method `bank`, and `clearing` is a
 * system-managed provider-clearing account (POS Card Clearing). Clearing is never a default,
 * never counts towards setup, and is not listed for selection — it is not available cash.
 * It settles only bank-method card receipts (the POS path names it explicitly).
 */
export type PaymentDirection = "receipt" | "payment"
export type PaymentMethod = "cash" | "bank"
export type PaymentChannel = "standard" | "card_clearing"

export interface ResolvedPaymentAccount {
  /** Ledger account id (accounts.id), never the payment-account row id. */
  accountId: string
  kind: PaymentAccountKind
  source: "explicit" | "default"
}

export type PaymentAccountResolution =
  | { ok: true; account: ResolvedPaymentAccount }
  | { ok: false; reason: "not_marked" | "kind_mismatch" | "ineligible" }

/** The kind a standard cash/bank method must settle through. */
export function kindForMethod(method: PaymentMethod): "cash" | "bank" {
  return method
}

/**
 * Whether a marked account of `kind` may settle `method` on `channel`. Clearing only settles
 * card receipts on its own channel; cash/bank kinds must match the method exactly.
 */
export function isKindEligibleForMethod(
  kind: string,
  method: PaymentMethod,
  channel: PaymentChannel = "standard"
): boolean {
  if (kind === "clearing") return method === "bank"
  if (channel === "card_clearing") return false
  return kind === kindForMethod(method)
}

/** Only cash/bank marks may be defaults or count towards feature setup. */
export function isDefaultEligibleKind(kind: string): boolean {
  return kind === "cash" || kind === "bank"
}

interface CandidateRow {
  accountId: string
  kind: string
  type: string
  isActive: boolean
  allowPosting: boolean
  systemKey: string | null
}

function checkCandidate(
  row: CandidateRow | undefined,
  method: PaymentMethod,
  channel: PaymentChannel
):
  | PaymentAccountResolution
  | { ok: true; account: Omit<ResolvedPaymentAccount, "source"> } {
  if (!row) return { ok: false, reason: "not_marked" }
  if (!isKindEligibleForMethod(row.kind, method, channel))
    return { ok: false, reason: "kind_mismatch" }
  if (
    row.type !== "ASSET" ||
    !row.isActive ||
    !row.allowPosting ||
    (row.systemKey === "CARD_CLEARING" && row.kind !== "clearing")
  )
    return { ok: false, reason: "ineligible" }
  return {
    ok: true,
    account: { accountId: row.accountId, kind: row.kind as PaymentAccountKind },
  }
}

const candidateSelection = {
  accountId: paymentAccounts.accountId,
  kind: paymentAccounts.kind,
  type: accounts.type,
  isActive: accounts.isActive,
  allowPosting: accounts.allowPosting,
  systemKey: accounts.systemKey,
}

function candidateQuery(conn: DB | Tx) {
  return conn
    .select(candidateSelection)
    .from(paymentAccounts)
    .innerJoin(
      accounts,
      and(
        eq(accounts.orgId, paymentAccounts.orgId),
        eq(accounts.id, paymentAccounts.accountId)
      )
    )
}

/**
 * Validates an explicitly chosen ledger account: it must be marked as a payment account of
 * this organisation, its kind must agree with the method, and it must still be an active,
 * postable asset. A payment-account row id or random UUID is `not_marked`, never stored.
 */
export async function validateExplicitPaymentAccount(
  conn: DB | Tx,
  orgId: string,
  input: { accountId: string; method: PaymentMethod; channel?: PaymentChannel }
): Promise<PaymentAccountResolution> {
  const [row] = await candidateQuery(conn).where(
    and(
      eq(paymentAccounts.orgId, orgId),
      eq(paymentAccounts.accountId, input.accountId)
    )
  )
  const checked = checkCandidate(row, input.method, input.channel ?? "standard")
  if (!checked.ok) return checked
  return { ok: true, account: { ...checked.account, source: "explicit" } }
}

/**
 * The organisation default for a direction, only when it is still eligible for the method:
 * a bank-kind default never settles a cash payment (the caller then uses the legacy CASH
 * mapping), and a deactivated or clearing default resolves to nothing.
 */
export async function resolveDefaultPaymentAccount(
  conn: DB | Tx,
  orgId: string,
  input: { direction: PaymentDirection; method: PaymentMethod }
): Promise<ResolvedPaymentAccount | null> {
  const [row] = await candidateQuery(conn).where(
    and(
      eq(paymentAccounts.orgId, orgId),
      input.direction === "receipt"
        ? eq(paymentAccounts.isDefaultReceipt, true)
        : eq(paymentAccounts.isDefaultPayment, true)
    )
  )
  const checked = checkCandidate(row, input.method, "standard")
  if (!checked.ok) return null
  return { ...checked.account, source: "default" }
}

/** Events that move money in (default receipt) or out (default payment), with their direction. */
const EVENT_DIRECTIONS: Readonly<Record<string, PaymentDirection>> = {
  customer_payment: "receipt",
  customer_advance: "receipt",
  employee_advance_recovered: "receipt",
  supplier_payment: "payment",
  supplier_advance: "payment",
  expense_reimbursement: "payment",
  employee_advance_given: "payment",
  employee_loan_disbursed: "payment",
}

type PostBusinessEvent = (
  actorId: string | null,
  orgId: string,
  event: any,
  tx?: any
) => Promise<unknown>

/**
 * Compatibility wrapper over accounting's postBusinessEvent, kept so existing module wiring
 * does not change shape: with feature.payment_accounts effective, a money event that names no
 * account posts to the organisation default for its direction when that default's kind agrees
 * with the method. An explicit `paymentAccountId` is kept (accounting core validates it).
 * Feature off, or no eligible default: the event passes through untouched to the legacy
 * CASH/BANK mapping, exactly as before.
 */
export function withPaymentAccountDefaults<
  T extends { postBusinessEvent: PostBusinessEvent },
>(accounting: T, database: DB = defaultDb): T {
  return new Proxy(accounting, {
    get(target, prop, receiver) {
      if (prop !== "postBusinessEvent")
        return Reflect.get(target, prop, receiver)
      const wrapped: PostBusinessEvent = async (actorId, orgId, event, tx) => {
        const direction =
          typeof event?.event === "string"
            ? EVENT_DIRECTIONS[event.event]
            : undefined
        const method =
          event?.method === "cash" || event?.method === "bank"
            ? (event.method as PaymentMethod)
            : undefined
        if (!direction || !method || event?.paymentAccountId)
          return target.postBusinessEvent(actorId, orgId, event, tx)
        const conn: DB | Tx = tx ?? database
        const snapshot = await getEntitlementSnapshot(conn, orgId)
        if (!isFeatureEffective(snapshot, PAYMENT_ACCOUNTS_FEATURE).effective)
          return target.postBusinessEvent(actorId, orgId, event, tx)
        const resolved = await resolveDefaultPaymentAccount(conn, orgId, {
          direction,
          method,
        })
        return target.postBusinessEvent(
          actorId,
          orgId,
          resolved ? { ...event, paymentAccountId: resolved.accountId } : event,
          tx
        )
      }
      return wrapped
    },
  })
}
