import { beforeAll, describe, expect, it } from "vitest"
import { randomUUID } from "node:crypto"
import { eq } from "drizzle-orm"
import { accounts, journalEntryLines, paymentAccounts } from "@avuny/db"

import { db } from "../../db.js"
import {
  createTestApp,
  createUser,
  createUserWithOrganization,
  expectFailure,
  expectOk,
} from "../../test-support/index.js"
import { getAccountingService } from "./deps.js"

describe(
  "payment account choice in business event posting (integration)",
  { timeout: 120_000 },
  () => {
    let orgId: string
    let actorId: string
    const accountingService = () => getAccountingService()

    beforeAll(async () => {
      const t = await createTestApp()
      const { org, owner } = await createUserWithOrganization(t.app)
      orgId = org.id
      actorId = owner.id
      const r = await db.transaction((tx) =>
        accountingService().initializeChartOfAccounts(orgId, tx)
      )
      if (!r.success) throw new Error("chart")
    })

    const linesOf = async (entryId: string) =>
      db
        .select()
        .from(journalEntryLines)
        .where(eq(journalEntryLines.journalEntryId, entryId))

    it("posts to the chosen payment account, and to the mapped one when none is chosen", async () => {
      const [extra] = await db
        .insert(accounts)
        .values({
          orgId,
          code: "1199",
          name: "Petty cash box",
          type: "ASSET",
          normalBalance: "DEBIT",
        })
        .returning()
      const [plain] = await db
        .insert(accounts)
        .values({
          orgId,
          code: "1198",
          name: "Unmarked asset",
          type: "ASSET",
          normalBalance: "DEBIT",
        })
        .returning()
      await db
        .insert(paymentAccounts)
        .values({ orgId, accountId: extra!.id, kind: "cash" })

      const base = {
        event: "customer_payment" as const,
        date: "2026-12-01",
        amountMinor: "500",
        method: "cash" as const,
      }

      const chosen = await accountingService().postBusinessEvent(
        actorId,
        orgId,
        {
          ...base,
          sourceId: randomUUID(),
          paymentAccountId: extra!.id,
        }
      )
      expect(chosen.success, JSON.stringify(chosen)).toBe(true)
      if (!chosen.success) return
      const chosenLines = await linesOf(chosen.data.id)
      expect(
        chosenLines.some((l) => l.accountId === extra!.id && l.debit > 0n)
      ).toBe(true)

      const mapped = await accountingService().postBusinessEvent(
        actorId,
        orgId,
        { ...base, sourceId: randomUUID() }
      )
      expect(mapped.success).toBe(true)
      if (!mapped.success) return
      expect(
        (await linesOf(mapped.data.id)).some((l) => l.accountId === extra!.id)
      ).toBe(false)

      const notMarked = await accountingService().postBusinessEvent(
        actorId,
        orgId,
        {
          ...base,
          sourceId: randomUUID(),
          paymentAccountId: plain!.id,
        }
      )
      expect(notMarked.success).toBe(false)
    })
  }
)

/* ---------------------------------------------- payment-account picker (#2049) */
describe("payment account options endpoint (integration)", { timeout: 120_000 }, () => {
  type OptionsPage = {
    items: Array<{ id: string; name: string }>
    nextCursor: string | null
  }

  async function seedTenant() {
    const t = await createTestApp()
    const { org, owner } = await createUserWithOrganization(t.app)
    const chart = await db.transaction((tx) =>
      getAccountingService().initializeChartOfAccounts(org.id, tx)
    )
    if (!chart.success) throw new Error("chart")
    return { t, org, owner }
  }

  async function addAccount(
    orgId: string,
    code: string,
    name: string,
    options: { isActive?: boolean } = {}
  ): Promise<string> {
    const [row] = await db
      .insert(accounts)
      .values({
        orgId,
        code,
        name,
        type: "ASSET",
        normalBalance: "DEBIT",
        isActive: options.isActive ?? true,
      })
      .returning()
    if (!row) throw new Error("account")
    return row.id
  }

  it("offers the marked cash and bank accounts, newest first, and hides clearing and inactive ones", async () => {
    const { org, owner } = await seedTenant()
    const base = `/accounting/organizations/${org.id}/payment-accounts/options`

    const cashId = await addAccount(org.id, "9101", "Main cash box")
    const bankId = await addAccount(org.id, "9102", "Bank current account")
    const clearingId = await addAccount(org.id, "9103", "POS card clearing")
    const inactiveId = await addAccount(org.id, "9104", "Closed bank account", {
      isActive: false,
    })
    const unmarkedId = await addAccount(org.id, "9105", "Unmarked asset")
    // Explicit timestamps: one multi-row insert would give every row the same
    // created_at, and the keyset would then fall back to the uuid, which is
    // random. The order under test is the timestamp one.
    await db.insert(paymentAccounts).values([
      { orgId: org.id, accountId: cashId, kind: "cash", createdAt: new Date("2026-12-01T01:00:00Z") },
      { orgId: org.id, accountId: bankId, kind: "bank", createdAt: new Date("2026-12-01T02:00:00Z") },
      { orgId: org.id, accountId: clearingId, kind: "clearing", createdAt: new Date("2026-12-01T03:00:00Z") },
      { orgId: org.id, accountId: inactiveId, kind: "bank", createdAt: new Date("2026-12-01T04:00:00Z") },
    ])

    const page = expectOk(await owner.api.get<OptionsPage>(base))
    // The id is the ledger account's, not the marking row's: `paymentAccountId`
    // on a payout is resolved as an account id by the payment-account port.
    expect(page.items.map((i) => i.id)).toEqual([bankId, cashId])
    expect(page.items.map((i) => i.name)).toEqual([
      "Bank current account — 9102",
      "Main cash box — 9101",
    ])
    expect(page.items.map((i) => i.id)).not.toContain(clearingId)
    expect(page.items.map((i) => i.id)).not.toContain(inactiveId)
    expect(page.items.map((i) => i.id)).not.toContain(unmarkedId)
    expect(page.nextCursor).toBeNull()
  })

  it("pages with a cursor, searches code or name, and narrows by kind", async () => {
    const { org, owner } = await seedTenant()
    const base = `/accounting/organizations/${org.id}/payment-accounts/options`

    const first = await addAccount(org.id, "9101", "Main cash box")
    const second = await addAccount(org.id, "9102", "Bank current account")
    const third = await addAccount(org.id, "9103", "Bank savings")
    await db.insert(paymentAccounts).values([
      { orgId: org.id, accountId: first, kind: "cash", createdAt: new Date("2026-12-02T01:00:00Z") },
      { orgId: org.id, accountId: second, kind: "bank", createdAt: new Date("2026-12-02T02:00:00Z") },
      { orgId: org.id, accountId: third, kind: "bank", createdAt: new Date("2026-12-02T03:00:00Z") },
    ])

    const page1 = expectOk(await owner.api.get<OptionsPage>(`${base}?limit=2`))
    expect(page1.items.map((i) => i.id)).toEqual([third, second])
    expect(page1.nextCursor).not.toBeNull()

    const page2 = expectOk(
      await owner.api.get<OptionsPage>(`${base}?limit=2&cursor=${page1.nextCursor}`)
    )
    expect(page2.items.map((i) => i.id)).toEqual([first])
    expect(page2.nextCursor).toBeNull()

    const byName = expectOk(await owner.api.get<OptionsPage>(`${base}?search=savings`))
    expect(byName.items.map((i) => i.id)).toEqual([third])
    const byCode = expectOk(await owner.api.get<OptionsPage>(`${base}?search=9101`))
    expect(byCode.items.map((i) => i.id)).toEqual([first])

    const cashOnly = expectOk(await owner.api.get<OptionsPage>(`${base}?kind=cash`))
    expect(cashOnly.items.map((i) => i.id)).toEqual([first])
  })

  it("rejects an anonymous caller and a user outside the organization", async () => {
    const { t, org } = await seedTenant()
    const outsider = await createUser(t.app)
    const base = `/accounting/organizations/${org.id}/payment-accounts/options`
    expectFailure(await t.anonymous.get(base), 401)
    expectFailure(await outsider.api.get(base), 403)
  })
})
