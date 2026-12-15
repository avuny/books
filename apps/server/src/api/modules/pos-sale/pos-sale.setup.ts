import { and, eq } from "drizzle-orm"
import { accounts, partyRoles, parties, paymentAccounts, type DB, type Tx } from "@avuny/db"
import { POS_WALK_IN_CUSTOMER_NAME } from "@avuny/contracts"

/** System key of the per-organization Card Clearing ledger account (not a real bank account). */
export const CARD_CLEARING_SYSTEM_KEY = "CARD_CLEARING"
const CARD_CLEARING_NAME = "Card Clearing"
const CARD_CLEARING_FIRST_CODE = 1190
const CARD_CLEARING_CODE_TRIES = 10

export interface CardClearingAccount {
  accountId: string
  paymentAccountId: string
}

/**
 * Finds or creates the organization's Card Clearing account: an active, postable asset account under Current
 * Assets, marked as a payment account of kind clearing so card receipts can be posted to it without it
 * counting as available bank money, a default, or feature setup. Real bank accounts are
 * never touched. Safe to call concurrently and repeatedly: unique indexes decide and the loser reads the winner.
 * Settlement batches, processors, deposits and fees are mapped later onto this account (not built here).
 */
export async function ensureCardClearingAccount(db: DB | Tx, orgId: string): Promise<CardClearingAccount> {
  const find = async () => {
    const [row] = await db
      .select({ accountId: accounts.id })
      .from(accounts)
      .where(and(eq(accounts.orgId, orgId), eq(accounts.systemKey, CARD_CLEARING_SYSTEM_KEY)))
    return row?.accountId
  }

  let accountId = await find()
  if (!accountId) {
    const [parent] = await db
      .select({ id: accounts.id })
      .from(accounts)
      .where(and(eq(accounts.orgId, orgId), eq(accounts.systemKey, "CURRENT_ASSETS")))
    for (let i = 0; i < CARD_CLEARING_CODE_TRIES && !accountId; i++) {
      await db
        .insert(accounts)
        .values({
          orgId,
          code: String(CARD_CLEARING_FIRST_CODE + i),
          name: CARD_CLEARING_NAME,
          description: "Card payments received and not yet settled to a bank account",
          type: "ASSET",
          normalBalance: "DEBIT",
          parentId: parent?.id ?? null,
          systemKey: CARD_CLEARING_SYSTEM_KEY,
        })
        .onConflictDoNothing()
      accountId = await find()
    }
    if (!accountId) throw new Error("CARD_CLEARING_ACCOUNT_UNAVAILABLE")
  }

  await db
    .insert(paymentAccounts)
    .values({ orgId, accountId, kind: "clearing" })
    .onConflictDoUpdate({
      target: [paymentAccounts.orgId, paymentAccounts.accountId],
      set: { kind: "clearing", isDefaultReceipt: false, isDefaultPayment: false },
    })
  const [pa] = await db
    .select({ id: paymentAccounts.id })
    .from(paymentAccounts)
    .where(and(eq(paymentAccounts.orgId, orgId), eq(paymentAccounts.accountId, accountId)))
  return { accountId, paymentAccountId: pa!.id }
}

/**
 * Finds or creates the system-managed Walk-in Customer: one per organization (unique partial index), an active
 * customer so ordinary documents accept it. Walk-in sales keep full accounting and sales history under this party.
 */
export async function ensureWalkInCustomer(db: DB | Tx, orgId: string): Promise<string> {
  const find = async () => {
    const [row] = await db
      .select({ id: parties.id })
      .from(parties)
      .where(and(eq(parties.orgId, orgId), eq(parties.isWalkIn, true)))
    return row?.id
  }
  let partyId = await find()
  if (!partyId) {
    await db
      .insert(parties)
      .values({ orgId, partyType: "ORGANIZATION", displayName: POS_WALK_IN_CUSTOMER_NAME, isWalkIn: true })
      .onConflictDoNothing()
    partyId = await find()
    if (!partyId) throw new Error("WALK_IN_CUSTOMER_UNAVAILABLE")
  }
  // The role is only written when the party does not already carry it (#1549): one round trip, not two,
  // on the common path, because this runs on every quick sale.
  const [withRole] = await db
    .select({ roleId: partyRoles.id })
    .from(partyRoles)
    .where(and(eq(partyRoles.orgId, orgId), eq(partyRoles.partyId, partyId), eq(partyRoles.role, "CUSTOMER")))
  if (!withRole) {
    await db.insert(partyRoles).values({ orgId, partyId, role: "CUSTOMER", isActive: true }).onConflictDoNothing()
  }
  return partyId
}
