import {
  PaymentAccountErrorCode as Code,
  type PaymentAccountDto,
  type PaymentAccountKind,
} from "@avuny/contracts"
import { accounts, and, eq, ne, paymentAccounts, sql, type DB, type Tx } from "@avuny/db"
import { isDefaultEligibleKind } from "./payment-account.boundary.js"

/**
 * Serialises payment-account writes with accounting postings for the organisation (same
 * advisory-lock key as accounting.repository lockOrg), so create/delete/set-defaults cannot
 * race each other or a posting resolving a default.
 */
async function lockOrg(tx: Tx, orgId: string): Promise<void> {
  await tx.execute(
    sql`select pg_advisory_xact_lock(hashtextextended(${`accounting:${orgId}`}, 0))`
  )
}

export type PaymentAccountResult<T> =
  { ok: true; data: T } | { ok: false; code: Code }

const fail = (code: Code) => ({ ok: false as const, code })

export async function listPaymentAccounts(
  db: DB | Tx,
  orgId: string
): Promise<PaymentAccountDto[]> {
  const rows = await db
    .select({
      id: paymentAccounts.id,
      accountId: paymentAccounts.accountId,
      accountCode: accounts.code,
      accountName: accounts.name,
      kind: paymentAccounts.kind,
      isDefaultReceipt: paymentAccounts.isDefaultReceipt,
      isDefaultPayment: paymentAccounts.isDefaultPayment,
    })
    .from(paymentAccounts)
    .innerJoin(
      accounts,
      and(
        eq(accounts.orgId, paymentAccounts.orgId),
        eq(accounts.id, paymentAccounts.accountId)
      )
    )
    .where(
      and(eq(paymentAccounts.orgId, orgId), ne(paymentAccounts.kind, "clearing"))
    )
  return rows
    .map((r) => ({ ...r, kind: r.kind as PaymentAccountKind }))
    .sort((a, b) => a.accountCode.localeCompare(b.accountCode))
}

/** Marks a ledger account as a cash or bank account. It must be an active, postable asset account of the organization. */
export async function createPaymentAccount(
  db: DB,
  input: { orgId: string; accountId: string; kind: PaymentAccountKind }
): Promise<PaymentAccountResult<PaymentAccountDto>> {
  const { orgId, accountId, kind } = input
  return db.transaction(async (tx) => {
    await lockOrg(tx, orgId)
    const [account] = await tx
      .select()
      .from(accounts)
      .where(and(eq(accounts.orgId, orgId), eq(accounts.id, accountId)))
    if (
      !isDefaultEligibleKind(kind) ||
      !account ||
      account.systemKey === "CARD_CLEARING" ||
      account.type !== "ASSET" ||
      !account.isActive ||
      !account.allowPosting
    )
      return fail(Code.PAYMENT_ACCOUNT_ACCOUNT_INVALID)
    const [existing] = await tx
      .select({ id: paymentAccounts.id })
      .from(paymentAccounts)
      .where(
        and(
          eq(paymentAccounts.orgId, orgId),
          eq(paymentAccounts.accountId, accountId)
        )
      )
    if (existing) return fail(Code.PAYMENT_ACCOUNT_ALREADY_MARKED)
    const [row] = await tx
      .insert(paymentAccounts)
      .values({ orgId, accountId, kind })
      .returning()
    return {
      ok: true as const,
      data: {
        id: row!.id,
        accountId,
        accountCode: account.code,
        accountName: account.name,
        kind,
        isDefaultReceipt: false,
        isDefaultPayment: false,
      },
    }
  })
}

/** Removes the mark. A default account cannot be removed until another one takes its place. */
export async function deletePaymentAccount(
  db: DB,
  input: { orgId: string; id: string }
): Promise<PaymentAccountResult<null>> {
  return db.transaction(async (tx) => {
    await lockOrg(tx, input.orgId)
    const [row] = await tx
      .select()
      .from(paymentAccounts)
      .where(
        and(
          eq(paymentAccounts.orgId, input.orgId),
          eq(paymentAccounts.id, input.id)
        )
      )
    if (!row) return fail(Code.PAYMENT_ACCOUNT_NOT_FOUND)
    if (!isDefaultEligibleKind(row.kind))
      return fail(Code.PAYMENT_ACCOUNT_ACCOUNT_INVALID)
    if (row.isDefaultReceipt || row.isDefaultPayment)
      return fail(Code.PAYMENT_ACCOUNT_IS_DEFAULT)
    await tx.delete(paymentAccounts).where(eq(paymentAccounts.id, row.id))
    return { ok: true as const, data: null }
  })
}

/** Sets both defaults in one step: the receipt account (money in) and the payment account (money out). */
export async function setPaymentAccountDefaults(
  db: DB,
  input: { orgId: string; receiptId: string; paymentId: string }
): Promise<PaymentAccountResult<null>> {
  const { orgId, receiptId, paymentId } = input
  return db.transaction(async (tx) => {
    await lockOrg(tx, orgId)
    const rows = await tx
      .select({
        id: paymentAccounts.id,
        kind: paymentAccounts.kind,
        type: accounts.type,
        isActive: accounts.isActive,
        allowPosting: accounts.allowPosting,
        systemKey: accounts.systemKey,
      })
      .from(paymentAccounts)
      .innerJoin(
        accounts,
        and(
          eq(accounts.orgId, paymentAccounts.orgId),
          eq(accounts.id, paymentAccounts.accountId)
        )
      )
      .where(eq(paymentAccounts.orgId, orgId))
    const byId = new Map(rows.map((r) => [r.id, r]))
    if (!byId.has(receiptId) || !byId.has(paymentId))
      return fail(Code.PAYMENT_ACCOUNT_NOT_FOUND)
    const eligible = (id: string) => {
      const r = byId.get(id)!
      return (
        isDefaultEligibleKind(r.kind) &&
        r.systemKey !== "CARD_CLEARING" &&
        r.type === "ASSET" &&
        r.isActive &&
        r.allowPosting
      )
    }
    if (!eligible(receiptId) || !eligible(paymentId))
      return fail(Code.PAYMENT_ACCOUNT_ACCOUNT_INVALID)
    // Clear first: the partial unique indexes allow one default of each kind per organization.
    await tx
      .update(paymentAccounts)
      .set({ isDefaultReceipt: false, isDefaultPayment: false })
      .where(eq(paymentAccounts.orgId, orgId))
    await tx
      .update(paymentAccounts)
      .set({ isDefaultReceipt: true })
      .where(eq(paymentAccounts.id, receiptId))
    await tx
      .update(paymentAccounts)
      .set({ isDefaultPayment: true })
      .where(eq(paymentAccounts.id, paymentId))
    return { ok: true as const, data: null }
  })
}

/** Setup steps missing before feature.payment_accounts can be switched on (FEATURES-SPEC 5.2). */
export async function paymentAccountsSetupMissing(
  db: DB | Tx,
  orgId: string
): Promise<string[]> {
  const rows = await db
    .select({
      kind: paymentAccounts.kind,
      isDefaultReceipt: paymentAccounts.isDefaultReceipt,
      isDefaultPayment: paymentAccounts.isDefaultPayment,
      type: accounts.type,
      isActive: accounts.isActive,
      allowPosting: accounts.allowPosting,
      systemKey: accounts.systemKey,
    })
    .from(paymentAccounts)
    .innerJoin(
      accounts,
      and(
        eq(accounts.orgId, paymentAccounts.orgId),
        eq(accounts.id, paymentAccounts.accountId)
      )
    )
    .where(eq(paymentAccounts.orgId, orgId))
  // Only accounts that could actually settle a posting count: a deactivated, non-postable,
  // system-clearing or clearing default is setup still missing, not setup ready.
  const eligible = rows.filter(
    (r) =>
      isDefaultEligibleKind(r.kind) &&
      r.systemKey !== "CARD_CLEARING" &&
      r.type === "ASSET" &&
      r.isActive &&
      r.allowPosting
  )
  if (eligible.length === 0) return ["PAYMENT_ACCOUNT_REQUIRED"]
  const missing: string[] = []
  if (!eligible.some((i) => i.isDefaultReceipt))
    missing.push("DEFAULT_RECEIPT_ACCOUNT")
  if (!eligible.some((i) => i.isDefaultPayment))
    missing.push("DEFAULT_PAYMENT_ACCOUNT")
  return missing
}
