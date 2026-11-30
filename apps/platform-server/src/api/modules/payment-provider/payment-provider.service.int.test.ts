import { beforeEach, describe, expect, it } from "vitest"
import { desc, eq } from "@avuny/db"
import {
  paymentProviders,
  platformAdmins,
  platformAuditEvents,
} from "@avuny/db"
import {
  CreatePaymentProviderSchema,
  PLATFORM_AUDIT_ACTIONS,
  UpdatePaymentProviderSchema,
} from "@avuny/contracts/platform-admin"
import { db } from "../../db.js"
import { resetPlatformTables } from "../../test-support/database.js"
import {
  createPaymentProvider,
  listPaymentProviders,
  updatePaymentProvider,
} from "./payment-provider.service.js"

/** #196: config changes are audited (credential-like values masked) and never returned raw. */

const CTX = { ipAddress: null, userAgent: null }

beforeEach(async () => {
  await resetPlatformTables(db)
})

const unwrap = <T>(r: { success: boolean; data?: T }): T => {
  if (!r.success) throw new Error("expected success")
  return r.data as T
}

const makeAdmin = async () => {
  const [admin] = await db
    .insert(platformAdmins)
    .values({
      email: "a@example.com",
      name: "A",
      passwordHash: "x",
      status: "active",
    })
    .returning()
  return admin!
}

describe("payment provider safeguards (#196)", () => {
  it("audits a config change with before and after", async () => {
    const admin = await makeAdmin()
    const created = unwrap(
      await createPaymentProvider(
        db,
        admin,
        CreatePaymentProviderSchema.parse({
          code: "paymob",
          name: "Paymob",
          secretRef: "PAYMOB_TEST",
          config: { integrationIds: [1] },
        }),
        CTX
      )
    )
    const id = created.id

    await updatePaymentProvider(
      db,
      admin,
      id,
      UpdatePaymentProviderSchema.parse({ config: { integrationIds: [2] } }),
      CTX
    )
    const [event] = await db
      .select()
      .from(platformAuditEvents)
      .where(
        eq(
          platformAuditEvents.action,
          PLATFORM_AUDIT_ACTIONS.PAYMENT_PROVIDER_UPDATED
        )
      )
      .orderBy(desc(platformAuditEvents.occurredAt))
    expect(event!.before).toMatchObject({ config: { integrationIds: [1] } })
    expect(event!.after).toMatchObject({ config: { integrationIds: [2] } })
  })

  it("masks a credential-like value on read and in the audit row (older data)", async () => {
    const admin = await makeAdmin()
    const [row] = await db
      .insert(paymentProviders)
      .values({
        code: "legacy",
        name: "Legacy",
        environment: "test",
        config: { apiKey: "sk_live_abc", nested: { password: "p" }, ok: "v" },
        updatedBy: admin.id,
      })
      .returning()
    const list = unwrap(await listPaymentProviders(db))
    expect(JSON.stringify(list)).not.toContain("sk_live_abc")
    expect(list.items[0]!.config).toEqual({
      apiKey: "***",
      nested: { password: "***" },
      ok: "v",
    })

    await updatePaymentProvider(
      db,
      admin,
      row!.id,
      UpdatePaymentProviderSchema.parse({ name: "Legacy 2" }),
      CTX
    )
    const [event] = await db
      .select()
      .from(platformAuditEvents)
      .where(
        eq(
          platformAuditEvents.action,
          PLATFORM_AUDIT_ACTIONS.PAYMENT_PROVIDER_UPDATED
        )
      )
    expect(JSON.stringify(event)).not.toContain("sk_live_abc")
  })

  it("the database rejects a key-shaped secretRef", async () => {
    await expect(
      db.insert(paymentProviders).values({
        code: "bad",
        name: "Bad",
        environment: "test",
        secretRef: "sk_live_51Habc",
      })
    ).rejects.toThrow()
    await expect(
      db.insert(paymentProviders).values({
        code: "bad2",
        name: "Bad",
        environment: "test",
        secretRef: "DATABASE_URL",
      })
    ).rejects.toThrow()
  })
})
