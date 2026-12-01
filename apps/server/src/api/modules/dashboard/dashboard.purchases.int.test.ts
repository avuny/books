import { beforeAll, describe, expect, it } from "vitest"
import type { DashboardWidgetResponse } from "@avuny/contracts"
import { recomputeEntitlements } from "@avuny/entitlements"
import {
  organizationEntitlementOverrides,
  organizationModules,
} from "@avuny/db"
import {
  createTestApp,
  createUserWithOrganization,
  expectOk,
  type TestApp,
} from "../../test-support/index.js"
import { insertDashboardBills } from "../../test-support/dashboard-bills.js"

// New dashboard coverage, not evidence that vendor-bill posting/reversal workflows pass.
describe(
  "dashboard purchases source numbers (integration)",
  { timeout: 120_000 },
  () => {
    let t: TestApp
    beforeAll(async () => {
      t = await createTestApp()
    })

    it("sums posted bills ex tax, excludes drafts/reversals/outside dates, and never adds another currency", async () => {
      const { owner, org } = await createUserWithOrganization(t.app)
      const { db } = await import("../../db.js")
      await db.insert(organizationEntitlementOverrides).values({
        orgId: org.id,
        key: "module.purchasing",
        kind: "module",
        value: true,
        reason: "dashboard test",
      })
      await db
        .insert(organizationModules)
        .values({
          orgId: org.id,
          moduleKey: "module.purchasing",
          enabled: true,
        })
      await recomputeEntitlements(db, org.id, { cause: "dashboard_test" })
      const supplier = expectOk(
        await owner.api.post<{ id: string }>(
          `/party/organizations/${org.id}/parties`,
          {
            json: {
              partyType: "ORGANIZATION",
              displayName: "Purchases Supplier",
              legalName: "Purchases Supplier Ltd",
              roles: ["VENDOR"],
            },
          }
        ),
        201
      )
      await insertDashboardBills(org.id, supplier.id, org.defaultCurrency, [
        { date: "2020-01-01", subtotal: 12000, tax: 1680 },
        { date: "2020-01-10", subtotal: 3000 },
        { date: "2020-01-05", subtotal: 8000, status: "DRAFT" },
        { date: "2020-01-06", subtotal: 9000, status: "REVERSED" },
        {
          date: "2020-01-07",
          subtotal: 7000,
          currency: org.defaultCurrency === "EUR" ? "USD" : "EUR",
        },
        { date: "2020-01-11", subtotal: 9999 },
        { date: "2019-12-25", subtotal: 10000 },
        { date: "2019-12-21", subtotal: 9999 },
      ])
      const read = (
        from: string,
        to: string,
        compare: "true" | "false" = "true"
      ) =>
        owner.api.get<DashboardWidgetResponse>(
          `/dashboard/organizations/${org.id}/widgets/purchases`,
          {
            query: { range: "custom", from, to, compare },
          }
        )
      const current = expectOk(await read("2020-01-01", "2020-01-10"), 200)
      expect(current.id).toBe("purchases")
      expect(current.scope).toBe("organization")
      expect(current.data).toMatchObject({
        currency: org.defaultCurrency,
        value: "15000",
        previous: "10000",
        changeBp: "5000",
        otherCurrencyCount: 1,
      })
      expect(
        expectOk(await read("2020-01-01", "2020-01-10", "false"), 200).data
      ).toMatchObject({
        value: "15000",
        previous: null,
        changeBp: null,
      })
      // A completely empty prior period is zero, and percent must stay null rather than infinity.
      expect(
        expectOk(await read("2019-12-25", "2019-12-25"), 200).data
      ).toMatchObject({
        value: "10000",
        previous: "0",
        changeBp: null,
        otherCurrencyCount: 0,
      })
    })
  }
)
