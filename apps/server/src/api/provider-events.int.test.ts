import { beforeAll, describe, expect, it } from "vitest"
import { eq } from "drizzle-orm"
import {
  createDraftInvoice,
  ingestProviderEvent,
  issueInvoice,
  submitPayment,
  type ProviderEvent,
} from "@avuny/entitlements"
import {
  invoices,
  payments,
  plans,
  providerEvents,
  subscriptions,
} from "@avuny/db"
import {
  createTestApp,
  createUserWithOrganization,
} from "./test-support/index.js"

const day = (n: number) => new Date(Date.UTC(2026, 10, n))

/** AC8: duplicated, replayed and reordered provider events never double-apply or move state back. */
describe("provider event ledger (real database)", () => {
  let db: typeof import("./db.js").db
  let subId: string
  const tag = `pe${Date.now()}`
  const ref = `sub_${tag}`

  beforeAll(async () => {
    const app = await createTestApp()
    db = (await import("./db.js")).db
    const orgId = (await createUserWithOrganization(app.app)).org.id
    const [p] = await db
      .insert(plans)
      .values({
        code: `pe_${tag}`,
        name: "PE",
        tier: 1,
        isPublic: false,
        isPurchasable: false,
      })
      .returning()
    // The creation path now subscribes every new organisation on the shipped default (#1736), so
    // this test replaces that subscription rather than adding a second live one: one live
    // subscription per organisation is a database invariant (subscriptions_org_live_uidx).
    await db.delete(subscriptions).where(eq(subscriptions.orgId, orgId))
    const [s] = await db
      .insert(subscriptions)
      .values({
        orgId,
        planId: p!.id,
        status: "created",
        provider: "testpay",
        providerSubscriptionRef: ref,
      })
      .returning()
    subId = s!.id
  })

  const paid = (id: string, at: Date, end: Date): ProviderEvent => ({
    type: "payment_succeeded",
    eventId: `${tag}_${id}`,
    providerSubscriptionRef: ref,
    occurredAt: at,
    periodStart: at,
    periodEnd: end,
  })
  const failed = (id: string, at: Date): ProviderEvent => ({
    type: "payment_failed",
    eventId: `${tag}_${id}`,
    providerSubscriptionRef: ref,
    occurredAt: at,
  })
  const sub = async () =>
    (
      await db.select().from(subscriptions).where(eq(subscriptions.id, subId))
    )[0]!

  it("applies once, skips a duplicate, and ignores an older event", async () => {
    const first = await ingestProviderEvent(
      db,
      "testpay",
      paid("a", day(5), day(35))
    )
    expect(first).toEqual({ duplicate: false, outcome: "applied" })
    expect((await sub()).status).toBe("active")

    const again = await ingestProviderEvent(
      db,
      "testpay",
      paid("a", day(5), day(35))
    )
    expect(again).toEqual({ duplicate: true })

    // A failure that happened BEFORE the payment arrives late: stale, state stays active.
    const late = await ingestProviderEvent(db, "testpay", failed("b", day(3)))
    expect(late).toEqual({ duplicate: false, outcome: "stale" })
    expect((await sub()).status).toBe("active")

    const newer = await ingestProviderEvent(db, "testpay", failed("c", day(40)))
    expect(newer).toEqual({ duplicate: false, outcome: "applied" })
    expect((await sub()).status).toBe("past_due")
  })

  it("records unmatched events and keeps every row in the ledger", async () => {
    const stray: ProviderEvent = {
      ...failed("z", day(6)),
      providerSubscriptionRef: `nope_${tag}`,
    }
    expect(await ingestProviderEvent(db, "testpay", stray)).toEqual({
      duplicate: false,
      outcome: "unmatched",
    })
    const rows = await db
      .select()
      .from(providerEvents)
      .where(eq(providerEvents.provider, "testpay"))
    const mine = rows.filter((r) => r.eventId.startsWith(tag))
    expect(
      mine.map((r) => `${r.eventId.slice(tag.length + 1)}:${r.outcome}`).sort()
    ).toEqual(["a:applied", "b:stale", "c:applied", "z:unmatched"])
    expect(mine.every((r) => r.processedAt)).toBe(true)
  })
})

/**
 * The one-off checkout path (#2138, BKS-09): the amount and currency the gateway reports are checked
 * against the invoice before the payment is confirmed. The bug these cover: `apply()` confirmed the
 * payment without reading the amount at all, so a one-pound payment settled a full-price invoice and
 * activated the plan.
 */
describe("provider event amount check on a one-off checkout (real database)", () => {
  const tag = `pa${Date.now()}`
  let db: typeof import("./db.js").db
  let invoiceId: string
  let providerRef: string

  const seed = async () => {
    const app = await createTestApp()
    db = (await import("./db.js")).db
    const orgId = (await createUserWithOrganization(app.app)).org.id
    const draft = await createDraftInvoice(db, {
      orgId,
      currency: "EGP",
      lines: [{ description: "Plan", unitAmountMinor: 90_000 }],
    })
    await issueInvoice(db, draft.id)
    invoiceId = draft.id
    providerRef = `ch_${tag}_${Math.random().toString(36).slice(2, 8)}`
    await submitPayment(db, {
      invoiceId,
      provider: "testpay",
      idempotencyKey: `${providerRef}-pay`,
      providerRef,
    })
  }

  const invoice = async () =>
    (await db.select().from(invoices).where(eq(invoices.id, invoiceId)))[0]!
  const payment = async () =>
    (await db.select().from(payments).where(eq(payments.providerRef, providerRef)))[0]!

  const success = (id: string, amountMinor: number, currency = "EGP"): ProviderEvent => ({
    type: "payment_succeeded",
    eventId: `${tag}_${id}`,
    providerPaymentRef: providerRef,
    occurredAt: day(10),
    amountMinor,
    currency,
  })

  beforeAll(seed)

  it("refuses a smaller amount, leaves the invoice open and the payment pending", async () => {
    const r = await ingestProviderEvent(db, "testpay", success("small", 1))
    expect(r).toEqual({ duplicate: false, outcome: "failed" })
    expect((await invoice()).status).toBe("open")
    expect((await invoice()).amountPaidMinor).toBe(0)
    expect((await payment()).status).toBe("pending")
    const [row] = await db
      .select()
      .from(providerEvents)
      .where(eq(providerEvents.eventId, `${tag}_small`))
    expect(row!.outcome).toBe("failed")
    expect(row!.error).toContain("PAYMENT_AMOUNT_MISMATCH")
  })

  it("refuses the wrong currency", async () => {
    const r = await ingestProviderEvent(
      db,
      "testpay",
      success("currency", 90_000, "USD")
    )
    expect(r).toEqual({ duplicate: false, outcome: "failed" })
    expect((await invoice()).status).toBe("open")
    expect((await payment()).status).toBe("pending")
    const [row] = await db
      .select()
      .from(providerEvents)
      .where(eq(providerEvents.eventId, `${tag}_currency`))
    expect(row!.error).toContain("PAYMENT_CURRENCY_MISMATCH")
  })

  it("settles on an exact match, and a duplicate delivery does not settle twice", async () => {
    const r = await ingestProviderEvent(db, "testpay", success("exact", 90_000))
    expect(r).toEqual({ duplicate: false, outcome: "applied" })
    const paid = await invoice()
    expect(paid.status).toBe("paid")
    expect(paid.amountPaidMinor).toBe(90_000)
    expect((await payment()).status).toBe("succeeded")

    // The same event delivered again stops at the ledger and changes nothing.
    const again = await ingestProviderEvent(db, "testpay", success("exact", 90_000))
    expect(again).toEqual({ duplicate: true })
    expect((await invoice()).amountPaidMinor).toBe(90_000)
  })
})

/**
 * The refund half of #2141 criterion 3 (BKS-16): a refund arrives as a second callback on the
 * same transaction that already settled. Its event id is distinct (`_refund` suffix), so the
 * ledger keeps both rows instead of dropping the refund as a duplicate of the payment, and
 * ingestion writes the refund money record on the payment with an `applied` outcome.
 */
describe("provider refund ingestion (real database)", () => {
  const tag = `pr${Date.now()}`
  let db: typeof import("./db.js").db
  let invoiceId: string
  let providerRef: string

  beforeAll(async () => {
    const app = await createTestApp()
    db = (await import("./db.js")).db
    const orgId = (await createUserWithOrganization(app.app)).org.id
    const draft = await createDraftInvoice(db, {
      orgId,
      currency: "EGP",
      lines: [{ description: "Plan", unitAmountMinor: 90_000 }],
    })
    await issueInvoice(db, draft.id)
    invoiceId = draft.id
    providerRef = `ch_${tag}`
    await submitPayment(db, {
      invoiceId,
      provider: "testpay",
      idempotencyKey: `${providerRef}-pay`,
      providerRef,
    })
  })

  it("ingests payment then refund for the same transaction and records both", async () => {
    const paidEvent: ProviderEvent = {
      type: "payment_succeeded",
      eventId: `${tag}_txn1`,
      providerPaymentRef: providerRef,
      occurredAt: day(10),
      amountMinor: 90_000,
      currency: "EGP",
    }
    expect(await ingestProviderEvent(db, "testpay", paidEvent)).toEqual({
      duplicate: false,
      outcome: "applied",
    })

    const refundEvent: ProviderEvent = {
      type: "refund_succeeded",
      eventId: `${tag}_txn1_refund`,
      providerPaymentRef: providerRef,
      occurredAt: day(12),
      amountMinor: 90_000,
      currency: "EGP",
    }
    expect(await ingestProviderEvent(db, "testpay", refundEvent)).toEqual({
      duplicate: false,
      outcome: "applied",
    })

    // Both ledger rows exist, each applied: the refund was not swallowed as a duplicate.
    const rows = await db
      .select()
      .from(providerEvents)
      .where(eq(providerEvents.provider, "testpay"))
    const mine = rows
      .filter((r) => r.eventId.startsWith(tag))
      .map((r) => `${r.eventId}:${r.outcome}`)
      .sort()
    expect(mine).toEqual([
      `${tag}_txn1:applied`,
      `${tag}_txn1_refund:applied`,
    ])

    // The money record: the payment is refunded with the refund in its meta, and the
    // invoice it settled is unmoved (ledger only, subscription state untouched).
    const [pay] = await db
      .select()
      .from(payments)
      .where(eq(payments.providerRef, providerRef))
    expect(pay!.status).toBe("refunded")
    expect(pay!.meta.refund).toMatchObject({
      key: `testpay:${tag}_txn1_refund`,
      amountMinor: 90_000,
      currency: "EGP",
    })
    const [inv] = await db
      .select()
      .from(invoices)
      .where(eq(invoices.id, invoiceId))
    expect(inv!.status).toBe("paid")
    expect(inv!.amountPaidMinor).toBe(90_000)

    // The same refund delivered again stops at the ledger and changes nothing.
    expect(await ingestProviderEvent(db, "testpay", refundEvent)).toEqual({
      duplicate: true,
    })
  })
})
