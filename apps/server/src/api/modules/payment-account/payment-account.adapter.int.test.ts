import { beforeAll, describe, expect, it } from "vitest"
import { randomUUID } from "node:crypto"
import { eq } from "drizzle-orm"
import {
  accounts,
  journalEntryLines,
  organizationEntitlementOverrides,
  organizationFeatures,
  paymentAccounts,
} from "@avuny/db"
import { recomputeEntitlements } from "@avuny/entitlements"

import { db } from "../../db.js"
import {
  createTestApp,
  createUserWithOrganization,
} from "../../test-support/index.js"
import { getAccountingService } from "../accounting/deps.js"
import {
  withPaymentAccountDefaults,
  PAYMENT_ACCOUNTS_FEATURE,
} from "./payment-account.adapter.js"

describe(
  "payment account defaults on payment postings (integration)",
  { timeout: 120_000 },
  () => {
    let orgId: string
    let actorId: string
    let receiptLedger: string
    let paymentLedger: string
    const accounting = () =>
      withPaymentAccountDefaults(getAccountingService() as any) as any

    beforeAll(async () => {
      const t = await createTestApp()
      const { org, owner } = await createUserWithOrganization(t.app)
      orgId = org.id
      actorId = owner.id
      const r = await db.transaction((tx) =>
        getAccountingService().initializeChartOfAccounts(orgId, tx)
      )
      if (!r.success) throw new Error("chart")
      const mk = async (code: string) =>
        (
          await db
            .insert(accounts)
            .values({
              orgId,
              code,
              name: `Bank ${code}`,
              type: "ASSET",
              normalBalance: "DEBIT",
            })
            .returning()
        )[0]!
      const rec = await mk("1181")
      const pay = await mk("1182")
      receiptLedger = rec.id
      paymentLedger = pay.id
      await db.insert(paymentAccounts).values([
        { orgId, accountId: rec.id, kind: "bank", isDefaultReceipt: true },
        { orgId, accountId: pay.id, kind: "bank", isDefaultPayment: true },
      ])
      await db.insert(organizationEntitlementOverrides).values({
        orgId,
        key: PAYMENT_ACCOUNTS_FEATURE,
        kind: "feature",
        value: true,
        reason: "adapter test",
      })
    })

    const post = async (event: "customer_payment" | "supplier_payment") => {
      const r = await accounting().postBusinessEvent(actorId, orgId, {
        event,
        date: "2026-12-01",
        amountMinor: "300",
        method: "bank",
        sourceId: randomUUID(),
      })
      expect(r.success, JSON.stringify(r)).toBe(true)
      return db
        .select()
        .from(journalEntryLines)
        .where(eq(journalEntryLines.journalEntryId, r.data.id))
    }

    it("uses the mapped account while the feature is off, then the defaults once it is on", async () => {
      await recomputeEntitlements(db, orgId, { cause: "test" })
      // entitled but opt-in: starts off
      let lines = await post("customer_payment")
      expect(lines.some((l) => l.accountId === receiptLedger)).toBe(false)

      await db
        .insert(organizationFeatures)
        .values({ orgId, featureKey: PAYMENT_ACCOUNTS_FEATURE, enabled: true })
      await recomputeEntitlements(db, orgId, { cause: "test" })

      lines = await post("customer_payment")
      expect(
        lines.some((l) => l.accountId === receiptLedger && l.debit > 0n)
      ).toBe(true)
      lines = await post("supplier_payment")
      expect(
        lines.some((l) => l.accountId === paymentLedger && l.credit > 0n)
      ).toBe(true)
    })
  }
)
