import { beforeEach, describe, expect, it } from "vitest"
import { and, eq } from "@avuny/db"
import { paymentProviders, platformAdmins, platformAuditEvents } from "@avuny/db"
import { PLATFORM_AUDIT_ACTIONS } from "@avuny/contracts/platform-admin"
import { db } from "../../db.js"
import { resetPlatformTables } from "../../test-support/database.js"
import {
  createPaymentProvider,
  listPaymentProviders,
  updatePaymentProvider,
} from "./payment-provider.service.js"

/**
 * Issue #196: the database refuses a secretRef that is not an environment variable name, an audit row
 * records config changes (credential-like values masked), and reads mask any legacy credential-like value.
 */
const ctx = { ipAddress: "127.0.0.1" } as never
const has = () => false

const makeAdmin = async () => {
  const [admin] = await db
    .insert(platformAdmins)
    .values({ email: `pp-${Date.now()}@avuny.dev`, name: "Gateway Admin", passwordHash: "x", status: "invited" })
    .returning()
  return admin!
}

const auditFor = async (resourceId: string, action: string) =>
  db
    .select()
    .from(platformAuditEvents)
    .where(and(eq(platformAuditEvents.resourceId, resourceId), eq(platformAuditEvents.action, action as never)))

describe("payment providers: secretRef and config safeguards (integration)", () => {
  beforeEach(async () => {
    await resetPlatformTables(db)
    await db.delete(paymentProviders)
  })

  it("the database check refuses a pasted key and accepts an environment variable name", async () => {
    await expect(
      db.insert(paymentProviders).values({ code: "badref", name: "Bad", secretRef: ["sk", "live", "abcdefghijklmnopqrstuvwx"].join("_") })
    ).rejects.toThrow()
    await expect(
      db.insert(paymentProviders).values({ code: "okref", name: "Ok", secretRef: "OKREF_TEST" })
    ).resolves.toBeDefined()
  })

  it("records config in the audit trail on update, before and after", async () => {
    const admin = await makeAdmin()
    const created = await createPaymentProvider(
      db,
      admin,
      { code: "paymob", name: "Paymob", environment: "test", sort: 0, countries: [], currencies: [], secretRef: "PAYMOB_TEST", config: { baseUrl: "https://a.example.com" } },
      ctx,
      has
    )
    expect(created.success).toBe(true)
    const id = created.success ? created.data.id : ""

    const updated = await updatePaymentProvider(db, admin, id, { config: { baseUrl: "https://b.example.com" }, reason: "switch host" }, ctx, has)
    expect(updated.success).toBe(true)

    const [event] = await auditFor(id, PLATFORM_AUDIT_ACTIONS.PAYMENT_PROVIDER_UPDATED)
    expect(event).toBeDefined()
    expect((event!.before as { config: unknown }).config).toEqual({ baseUrl: "https://a.example.com" })
    expect((event!.after as { config: unknown }).config).toEqual({ baseUrl: "https://b.example.com" })
    expect((event!.after as { reason: unknown }).reason).toBe("switch host")
  })

  it("records which secret reference was wired, while config credentials stay masked (#2226)", async () => {
    const admin = await makeAdmin()
    const created = await createPaymentProvider(
      db,
      admin,
      { code: "paymob", name: "Paymob", environment: "test", sort: 0, countries: [], currencies: [], secretRef: "PAYMOB_TEST", config: { baseUrl: "https://a.example.com", apiKey: "super-secret-value" } },
      ctx,
      has
    )
    expect(created.success).toBe(true)
    const id = created.success ? created.data.id : ""

    const [createdEvent] = await auditFor(id, PLATFORM_AUDIT_ACTIONS.PAYMENT_PROVIDER_CREATED)
    const after = createdEvent!.after as { secretRef: string; secretStatus: string; config: Record<string, unknown> }
    // The reference is the row's answer to "which secret did this admin wire".
    expect(after.secretRef).toBe("PAYMOB_TEST")
    // Presence is recorded beside it rather than gating it; this test's `has` returns false.
    expect(after.secretStatus).toBe("missing")
    // The credential beside it is still masked, in the same snapshot.
    expect(after.config).toEqual({ baseUrl: "https://a.example.com", apiKey: "***" })
    expect(JSON.stringify(createdEvent)).not.toContain("super-secret-value")

    const updated = await updatePaymentProvider(db, admin, id, { secretRef: "PAYMOB_LIVE" }, ctx, has)
    expect(updated.success).toBe(true)
    const [updatedEvent] = await auditFor(id, PLATFORM_AUDIT_ACTIONS.PAYMENT_PROVIDER_UPDATED)
    expect((updatedEvent!.before as { secretRef: string }).secretRef).toBe("PAYMOB_TEST")
    expect((updatedEvent!.after as { secretRef: string }).secretRef).toBe("PAYMOB_LIVE")
  })

  it("records a configured reference as configured without changing what is disclosed (#2226)", async () => {
    const admin = await makeAdmin()
    const configured = (name: string) => name === "PAYMOB_TEST"
    const created = await createPaymentProvider(
      db,
      admin,
      { code: "paymob2", name: "Paymob 2", environment: "test", sort: 1, countries: [], currencies: [], secretRef: "PAYMOB_TEST", config: { baseUrl: "https://a.example.com" } },
      ctx,
      configured
    )
    expect(created.success).toBe(true)
    const id = created.success ? created.data.id : ""

    const [event] = await auditFor(id, PLATFORM_AUDIT_ACTIONS.PAYMENT_PROVIDER_CREATED)
    const after = event!.after as { secretRef: string; secretStatus: string }
    // Same disclosure, different presence fact: the row varies with the world, not with the action.
    expect(after.secretRef).toBe("PAYMOB_TEST")
    expect(after.secretStatus).toBe("configured")
  })

  it("masks a credential-like value already stored, in the response and in the audit snapshot", async () => {
    const admin = await makeAdmin()
    const [row] = await db
      .insert(paymentProviders)
      .values({ code: "legacy", name: "Legacy", config: { baseUrl: "https://x.example.com", apiKey: "super-secret-value" } })
      .returning()

    const list = await listPaymentProviders(db, has)
    expect(list.success).toBe(true)
    const item = list.success ? list.data.items.find((p) => p.id === row!.id) : undefined
    expect(item?.config).toEqual({ baseUrl: "https://x.example.com", apiKey: "***" })
    expect(JSON.stringify(list)).not.toContain("super-secret-value")

    await updatePaymentProvider(db, admin, row!.id, { sort: 5 }, ctx, has)
    const [event] = await auditFor(row!.id, PLATFORM_AUDIT_ACTIONS.PAYMENT_PROVIDER_UPDATED)
    expect(JSON.stringify(event)).not.toContain("super-secret-value")
  })
})
