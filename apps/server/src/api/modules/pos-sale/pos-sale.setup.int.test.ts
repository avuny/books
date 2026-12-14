import { beforeAll, describe, expect, it } from "vitest"
import { and, eq } from "drizzle-orm"
import { accounts, parties, partyRoles, paymentAccounts } from "@avuny/db"
import { db } from "../../db.js"
import { createTestApp, createUserWithOrganization } from "../../test-support/index.js"
import { getAccountingService } from "../accounting/deps.js"
import { CARD_CLEARING_SYSTEM_KEY, ensureCardClearingAccount, ensureWalkInCustomer } from "./pos-sale.setup.js"

describe("quick sale setup helpers (integration)", { timeout: 120_000 }, () => {
  let orgId: string
  beforeAll(async () => {
    const t = await createTestApp()
    const { org } = await createUserWithOrganization(t.app)
    orgId = org.id
    const r = await db.transaction((tx) => getAccountingService().initializeChartOfAccounts(orgId, tx))
    if (!r.success) throw new Error("chart")
  })

  it("creates one Card Clearing payment account and returns it again on repeat and in parallel", async () => {
    const [a, b] = await Promise.all([ensureCardClearingAccount(db, orgId), ensureCardClearingAccount(db, orgId)])
    const c = await ensureCardClearingAccount(db, orgId)
    expect(a.accountId).toBe(b.accountId)
    expect(c).toEqual({ accountId: a.accountId, paymentAccountId: a.paymentAccountId })
    const rows = await db.select().from(accounts).where(and(eq(accounts.orgId, orgId), eq(accounts.systemKey, CARD_CLEARING_SYSTEM_KEY)))
    expect(rows).toHaveLength(1)
    expect(rows[0]).toMatchObject({ type: "ASSET", normalBalance: "DEBIT", allowPosting: true, isActive: true })
    const pas = await db.select().from(paymentAccounts).where(and(eq(paymentAccounts.orgId, orgId), eq(paymentAccounts.accountId, a.accountId)))
    expect(pas).toHaveLength(1)
    expect(pas[0]).toMatchObject({ kind: "clearing", isDefaultReceipt: false, isDefaultPayment: false })
  })

  it("creates one walk-in customer with an active customer role, also in parallel", async () => {
    const [a, b] = await Promise.all([ensureWalkInCustomer(db, orgId), ensureWalkInCustomer(db, orgId)])
    expect(a).toBe(b)
    expect(await ensureWalkInCustomer(db, orgId)).toBe(a)
    const rows = await db.select().from(parties).where(and(eq(parties.orgId, orgId), eq(parties.isWalkIn, true)))
    expect(rows).toHaveLength(1)
    const roles = await db.select().from(partyRoles).where(and(eq(partyRoles.orgId, orgId), eq(partyRoles.partyId, a)))
    expect(roles).toMatchObject([{ role: "CUSTOMER", isActive: true }])
  })
})
