import { beforeAll, describe, expect, it } from "vitest"
import { randomUUID } from "node:crypto"
import { eq } from "drizzle-orm"
import { accounts, journalEntryLines, paymentAccounts } from "@avuny/db"

import { db } from "../../db.js"
import {
  createTestApp,
  createUserWithOrganization,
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
