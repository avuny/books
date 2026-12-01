import { beforeAll, describe, expect, it } from "vitest"
import { accounts, and, eq } from "@avuny/db"
import { organizationEntitlementOverrides } from "@avuny/db"
import { recomputeEntitlements } from "@avuny/entitlements"

import { db } from "../../db.js"
import {
  createTestApp,
  createUserWithOrganization,
  expectFailure,
  expectOk,
  type TestApp,
} from "../../test-support/index.js"

const KEY = "feature.payment_accounts"
type List = {
  items: {
    id: string
    accountId: string
    kind: string
    isDefaultReceipt: boolean
    isDefaultPayment: boolean
  }[]
}
type Features = { features: { key: string; state: string }[] }

describe(
  "payment accounts and the feature switch (integration)",
  { timeout: 120_000 },
  () => {
    let t: TestApp
    let orgId: string
    let owner: Awaited<ReturnType<typeof createUserWithOrganization>>["owner"]
    const pa = () => `/paymentAccount/organizations/${orgId}/payment-accounts`
    const feat = () => `/organizationFeature/organizations/${orgId}/features`

    beforeAll(async () => {
      t = await createTestApp()
      const made = await createUserWithOrganization(t.app)
      orgId = made.org.id
      owner = made.owner
    })

    const assetAccounts = async () =>
      db
        .select()
        .from(accounts)
        .where(
          and(
            eq(accounts.orgId, orgId),
            eq(accounts.type, "ASSET"),
            eq(accounts.allowPosting, true)
          )
        )

    it("marks accounts, refuses bad ones, sets defaults, and gates the switch on setup", async () => {
      const assets = await assetAccounts()
      expect(assets.length).toBeGreaterThan(1)
      const [a, b] = assets
      const liability = (
        await db
          .select()
          .from(accounts)
          .where(
            and(
              eq(accounts.orgId, orgId),
              eq(accounts.type, "LIABILITY"),
              eq(accounts.allowPosting, true)
            )
          )
      )[0]!

      await db.insert(organizationEntitlementOverrides).values({
        orgId,
        key: KEY,
        kind: "feature",
        value: true,
        reason: "payment accounts test",
      })
      await recomputeEntitlements(db, orgId, { cause: "test" })

      // opt-in: entitled but starts off
      const start = expectOk(await owner.api.get<Features>(feat()))
      expect(start.features.find((f) => f.key === KEY)?.state).toBe("off")

      // no setup yet
      expectFailure(
        await owner.api.put(`${feat()}/${KEY}`, { json: { enabled: true } }),
        409
      )

      expectFailure(
        await owner.api.post<{ id: string }>(pa(), {
          json: { accountId: liability.id, kind: "bank" },
        }),
        422
      )
      const cash = expectOk(
        await owner.api.post<{ id: string }>(pa(), {
          json: { accountId: a!.id, kind: "cash" },
        }),
        201
      )
      const bank = expectOk(
        await owner.api.post<{ id: string }>(pa(), {
          json: { accountId: b!.id, kind: "bank" },
        }),
        201
      )
      expectFailure(
        await owner.api.post<{ id: string }>(pa(), {
          json: { accountId: a!.id, kind: "cash" },
        }),
        409
      )

      // accounts but no defaults: still needs setup
      expectFailure(
        await owner.api.put(`${feat()}/${KEY}`, { json: { enabled: true } }),
        409
      )

      const withDefaults = expectOk(
        await owner.api.put<List>(`${pa()}/defaults`, {
          json: {
            receiptPaymentAccountId: cash.id,
            paymentPaymentAccountId: bank.id,
          },
        })
      )
      expect(
        withDefaults.items.find((i) => i.id === cash.id)?.isDefaultReceipt
      ).toBe(true)
      expect(
        withDefaults.items.find((i) => i.id === bank.id)?.isDefaultPayment
      ).toBe(true)

      expectFailure(await owner.api.delete(`${pa()}/${cash.id}`), 409)

      const on = expectOk(
        await owner.api.put<Features>(`${feat()}/${KEY}`, {
          json: { enabled: true },
        })
      )
      expect(on.features.find((f) => f.key === KEY)?.state).toBe("enabled")
    })
  }
)
