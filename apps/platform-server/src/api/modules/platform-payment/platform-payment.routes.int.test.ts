import { beforeEach, describe, expect, it } from "vitest"
import { eq, inArray } from "@avuny/db"
import {
  createDraftInvoice,
  issueInvoice,
  submitPayment,
} from "@avuny/entitlements"
import {
  invoices,
  payments,
  providerEvents,
  currencies,
  organizationUsers,
  organizations,
  plans,
  subscriptions,
  timezones,
  userIdentifiers,
  users,
} from "@avuny/db"
import {
  PLATFORM_AUTH_COOKIE_NAME,
  type PlatformAdminDto,
  type PlatformAuthSuccess,
  type PlatformAcceptInviteResponse,
  type PlatformBillingMetrics,
  type PlatformInvoice,
  type PlatformInvoiceList,
  type PlatformPayment,
  type PlatformPaymentList,
} from "@avuny/contracts/platform-admin"
import { app } from "../../routes.js"
import { db } from "../../db.js"
import { resetPlatformTables } from "../../test-support/database.js"
import { syncPlatformRoles } from "../platform-role/platform-role.seed.js"
import { bootstrapPlatformAdmin } from "../platform-admin/platform-admin.bootstrap.js"
import { withFreshTotp } from "../../test-support/totp.js"

/** A5-02 manual transfer review over HTTP: confirm activates the subscription once; reject keeps it unpaid. */

interface ApiBody<T> {
  success: boolean
  data?: T
  code?: string
  message?: string
}

const request = async <T>(
  method: string,
  path: string,
  json?: unknown,
  cookie?: string
): Promise<{ status: number; body: ApiBody<T>; setCookie: string | null }> => {
  const res = await app.request(`/api${path}`, {
    method,
    headers: {
      ...(json !== undefined ? { "content-type": "application/json" } : {}),
      ...(cookie ? { cookie } : {}),
    },
    body: json === undefined ? undefined : JSON.stringify(json),
  })
  return {
    status: res.status,
    body: (await res.json()) as ApiBody<T>,
    setCookie: res.headers.get("set-cookie"),
  }
}

const get = <T>(path: string, cookie?: string) =>
  request<T>("GET", path, undefined, cookie)
const post = <T>(path: string, json?: unknown, cookie?: string) =>
  request<T>("POST", path, json, cookie)

const sessionCookieFrom = (setCookie: string | null): string => {
  expect(setCookie).toBeTruthy()
  const pair = setCookie!.split(";")[0]!
  expect(pair.startsWith(`${PLATFORM_AUTH_COOKIE_NAME}=`)).toBe(true)
  return pair
}

const PASSWORD = "correct horse battery staple"

/** Seeds roles, bootstraps the first super_admin and signs them in. */
const signInSuperAdmin = async (): Promise<{
  cookie: string
  admin: PlatformAdminDto
}> => {
  await syncPlatformRoles(db)
  const boot = await bootstrapPlatformAdmin(db, {
    email: "owner@avuny.dev",
    webAppUrl: "https://admin.example.com",
  })
  expect(boot.created).toBe(true)
  return acceptInviteAndSignIn(boot.inviteUrl!.split("token=")[1]!, "Owner One")
}

/** Full invite acceptance + TOTP enrollment; returns the session and admin. */
const acceptInviteAndSignIn = async (
  token: string,
  name: string
): Promise<{ cookie: string; admin: PlatformAdminDto }> => {
  const accept = await post<PlatformAcceptInviteResponse>(
    "/platform-auth/invites/accept",
    { token, name, password: PASSWORD }
  )
  expect(accept.status, JSON.stringify(accept.body)).toBe(200)
  const { enrollmentTicket, totpSecret } = accept.body.data!

  const enroll = await withFreshTotp(
    (code) =>
      post<PlatformAuthSuccess>("/platform-auth/invites/enroll-totp", {
        enrollmentTicket,
        code,
      }),
    totpSecret
  )
  expect(enroll.status, JSON.stringify(enroll.body)).toBe(200)
  return {
    cookie: sessionCookieFrom(enroll.setCookie),
    admin: enroll.body.data!.admin,
  }
}

beforeEach(async () => {
  await resetPlatformTables(db)
})

const seedOrg = async () => {
  const tag = `${Date.now()}${Math.floor(Math.random() * 1000)}`
  await db
    .insert(currencies)
    .values({ code: "EGP", name: "Egyptian pound" })
    .onConflictDoNothing()
  await db.insert(timezones).values({ name: "UTC" }).onConflictDoNothing()
  const [user] = await db
    .insert(users)
    .values({ name: "Owner", passwordHash: "x" })
    .returning()
  await db.insert(userIdentifiers).values({
    userId: user!.id,
    type: "email",
    value: `owner${tag}@orgtest.example`,
    isPrimary: true,
    verifiedAt: new Date(),
  })
  const [org] = await db
    .insert(organizations)
    .values({
      code: `orgt${tag}`,
      name: `Org Test ${tag}`,
      defaultCurrency: "EGP",
      timezone: "UTC",
    })
    .returning()
  await db.insert(organizationUsers).values({
    orgId: org!.id,
    userId: user!.id,
    type: "owner",
    username: "owner",
  })
  const [plan] = await db
    .insert(plans)
    .values({
      code: `orgplan${tag}`,
      name: `Plan ${tag}`,
      tier: 1,
      isPublic: false,
      isPurchasable: false,
    })
    .returning()
  const [sub] = await db
    .insert(subscriptions)
    .values({
      orgId: org!.id,
      planId: plan!.id,
      status: "created",
      provider: "manual_transfer",
      providerSubscriptionRef: `mt_${tag}`,
    })
    .returning()
  const cleanup = async () => {
    await db.delete(payments).where(eq(payments.orgId, org!.id))
    await db.delete(invoices).where(eq(invoices.orgId, org!.id))
    await db.delete(subscriptions).where(eq(subscriptions.orgId, org!.id))
    await db
      .delete(organizationUsers)
      .where(eq(organizationUsers.orgId, org!.id))
    await db.delete(organizations).where(eq(organizations.id, org!.id))
    await db.delete(users).where(eq(users.id, user!.id))
    await db.delete(plans).where(eq(plans.id, plan!.id))
  }
  return {
    sub: sub!,
    org: org!,
    tag,
    planName: `Plan ${tag}`,
    email: `owner${tag}@orgtest.example`,
    cleanup,
  }
}

const NIL = "00000000-0000-4000-8000-000000000000"

const seedPending = async (
  seeded: Awaited<ReturnType<typeof seedOrg>>,
  key: string
) => {
  const d = await createDraftInvoice(db, {
    orgId: seeded.org.id,
    subscriptionId: seeded.sub.id,
    currency: "EGP",
    lines: [{ description: "Pro, monthly", unitAmountMinor: 90000 }],
    periodStart: new Date(Date.UTC(2026, 10, 1)),
    periodEnd: new Date(Date.UTC(2026, 11, 1)),
  })
  const inv = await issueInvoice(db, d.id)
  const { payment } = await submitPayment(db, {
    invoiceId: inv.id,
    provider: "manual_transfer",
    idempotencyKey: key,
    transferReference: "TRX-9",
  })
  return { inv, payment }
}

describe("manual transfer review (A5-02)", () => {
  it("replays an unmatched gateway event once its payment exists, and refuses events that landed", async () => {
    const { cookie } = await signInSuperAdmin()
    const seeded = await seedOrg()
    try {
      const { payment } = await seedPending(seeded, `rpl-${seeded.tag}-1`)
      const [ev] = await db
        .insert(providerEvents)
        .values({
          provider: "fake",
          eventId: `evt-${seeded.tag}`,
          type: "payment_succeeded",
          outcome: "unmatched",
          payload: {
            type: "payment_succeeded",
            eventId: `evt-${seeded.tag}`,
            providerPaymentRef: `sess-${seeded.tag}`,
            occurredAt: new Date().toISOString(),
            // A gateway reports what it collected; a replay without it is refused (#2138).
            amountMinor: payment.amountMinor,
            currency: payment.currency,
          },
        })
        .returning()
      const still = await post<{ outcome: string }>(
        `/platform-provider-events/${ev!.id}/replay`,
        undefined,
        cookie
      )
      expect(still.status, JSON.stringify(still.body)).toBe(200)
      expect(still.body.data!.outcome).toBe("unmatched")

      await db
        .update(payments)
        .set({ provider: "fake", providerRef: `sess-${seeded.tag}` })
        .where(eq(payments.id, payment.id))
      const done = await post<{ outcome: string }>(
        `/platform-provider-events/${ev!.id}/replay`,
        undefined,
        cookie
      )
      expect(done.status, JSON.stringify(done.body)).toBe(200)
      expect(done.body.data!.outcome).toBe("applied")
      const [sub] = await db
        .select()
        .from(subscriptions)
        .where(eq(subscriptions.id, seeded.sub.id))
      expect(sub!.status).toBe("active")

      const again = await post(
        `/platform-provider-events/${ev!.id}/replay`,
        undefined,
        cookie
      )
      expect(again.status).toBe(409)
      const missing = await post(
        `/platform-provider-events/${NIL}/replay`,
        undefined,
        cookie
      )
      expect(missing.status).toBe(404)
    } finally {
      await db.delete(providerEvents).where(eq(providerEvents.provider, "fake"))
      await seeded.cleanup()
    }
  })

  it("records a refund once (ledger only), repeats with the same key, refuses another key and unpaid payments", async () => {
    const { cookie } = await signInSuperAdmin()
    const seeded = await seedOrg()
    try {
      const { payment } = await seedPending(seeded, `ref-${seeded.tag}-1`)
      const body = {
        reason: "Charged twice",
        idempotencyKey: "refund-key-0001",
      }
      const early = await post<PlatformPayment>(
        `/platform-payments/${payment.id}/refund`,
        body,
        cookie
      )
      expect(early.status).toBe(409)
      expect(early.body.code).toBe("PAYMENT_NOT_REFUNDABLE")

      await post(`/platform-payments/${payment.id}/confirm`, {}, cookie)
      const r1 = await post<PlatformPayment>(
        `/platform-payments/${payment.id}/refund`,
        body,
        cookie
      )
      expect(r1.status, JSON.stringify(r1.body)).toBe(200)
      expect(r1.body.data).toMatchObject({
        status: "refunded",
        refundReason: "Charged twice",
      })
      const [sub] = await db
        .select()
        .from(subscriptions)
        .where(eq(subscriptions.id, seeded.sub.id))
      expect(sub!.status).toBe("active")

      const r2 = await post<PlatformPayment>(
        `/platform-payments/${payment.id}/refund`,
        body,
        cookie
      )
      expect(r2.status).toBe(200)
      expect(r2.body.data!.refundedAt).toBe(r1.body.data!.refundedAt)

      const r3 = await post<PlatformPayment>(
        `/platform-payments/${payment.id}/refund`,
        { ...body, idempotencyKey: "refund-key-0002" },
        cookie
      )
      expect(r3.status).toBe(409)
      expect(r3.body.code).toBe("REFUND_KEY_REUSED")
    } finally {
      await seeded.cleanup()
    }
  })

  it("refunds part of a payment, adds the parts up, refuses an over-refund and does not double-count a retry", async () => {
    const { cookie } = await signInSuperAdmin()
    const seeded = await seedOrg()
    try {
      const { payment } = await seedPending(seeded, `prt-${seeded.tag}-1`)
      await post(`/platform-payments/${payment.id}/confirm`, {}, cookie)
      const total = payment.amountMinor
      expect(total).toBe(90000)
      const part = Math.floor(total / 3)

      const p1 = await post<PlatformPayment>(
        `/platform-payments/${payment.id}/refund`,
        {
          reason: "Part of the charge was wrong",
          idempotencyKey: `prt-${seeded.tag}-a`,
          amountMinor: part,
        },
        cookie
      )
      expect(p1.status, JSON.stringify(p1.body)).toBe(200)
      expect(p1.body.data).toMatchObject({
        status: "succeeded",
        refundedMinor: part,
      })

      // The same key is a retry, whatever amount it carries: it changes nothing.
      const retry = await post<PlatformPayment>(
        `/platform-payments/${payment.id}/refund`,
        {
          reason: "Part of the charge was wrong",
          idempotencyKey: `prt-${seeded.tag}-a`,
          amountMinor: 1,
        },
        cookie
      )
      expect(retry.status, JSON.stringify(retry.body)).toBe(200)
      expect(retry.body.data!.refundedMinor).toBe(part)

      // More than what is left is refused, and the ledger does not move.
      const over = await post<PlatformPayment>(
        `/platform-payments/${payment.id}/refund`,
        {
          reason: "More than is left",
          idempotencyKey: `prt-${seeded.tag}-b`,
          amountMinor: total - part + 1,
        },
        cookie
      )
      expect(over.status).toBe(422)
      expect(over.body.code).toBe("REFUND_AMOUNT_INVALID")

      // No amount means everything still refundable, which completes the refund.
      const p2 = await post<PlatformPayment>(
        `/platform-payments/${payment.id}/refund`,
        { reason: "The rest of it", idempotencyKey: `prt-${seeded.tag}-c` },
        cookie
      )
      expect(p2.status, JSON.stringify(p2.body)).toBe(200)
      expect(p2.body.data).toMatchObject({
        status: "refunded",
        refundedMinor: total,
      })

      // Nothing is left, and a new key is not a retry of either refund above.
      const after = await post<PlatformPayment>(
        `/platform-payments/${payment.id}/refund`,
        { reason: "One more", idempotencyKey: `prt-${seeded.tag}-d` },
        cookie
      )
      expect(after.status).toBe(409)
      expect(after.body.code).toBe("REFUND_KEY_REUSED")

      // Reconciliation counts what was returned, once, for the payment that returned it.
      const metrics = await get<PlatformBillingMetrics>(
        "/platform-billing-metrics",
        cookie
      )
      expect(metrics.status, JSON.stringify(metrics.body)).toBe(200)
      expect(metrics.body.data!.refundedLast30Days).toEqual([
        { currency: "EGP", count: 1, totalMinor: total },
      ])
    } finally {
      await seeded.cleanup()
    }
  })

  it("confirms once, activates the subscription, and a repeat changes nothing", async () => {
    const { cookie } = await signInSuperAdmin()
    const seeded = await seedOrg()
    try {
      const { inv, payment } = await seedPending(seeded, `rev-${seeded.tag}-1`)
      const list = await get<PlatformPaymentList>(
        "/platform-payments?status=pending",
        cookie
      )
      expect(list.status, JSON.stringify(list.body)).toBe(200)
      const row = list.body.data!.items.find((p) => p.id === payment.id)
      expect(row).toMatchObject({
        orgId: seeded.org.id,
        invoiceNumber: inv.number,
        transferReference: "TRX-9",
      })

      const ok1 = await post<PlatformPayment>(
        `/platform-payments/${payment.id}/confirm`,
        {},
        cookie
      )
      expect(ok1.status, JSON.stringify(ok1.body)).toBe(200)
      expect(ok1.body.data!.status).toBe("succeeded")
      const [sub] = await db
        .select()
        .from(subscriptions)
        .where(eq(subscriptions.id, seeded.sub.id))
      expect(sub!.status).toBe("active")
      expect(sub!.currentPeriodEnd!.toISOString()).toBe(
        "2026-12-01T00:00:00.000Z"
      )
      const [i] = await db
        .select()
        .from(invoices)
        .where(eq(invoices.id, inv.id))
      expect(i!.status).toBe("paid")

      const again = await post<PlatformPayment>(
        `/platform-payments/${payment.id}/confirm`,
        {},
        cookie
      )
      expect(again.status).toBe(200)
      const [after] = await db
        .select()
        .from(invoices)
        .where(eq(invoices.id, inv.id))
      expect(after!.amountPaidMinor).toBe(90000)

      const late = await post(
        `/platform-payments/${payment.id}/reject`,
        { reason: "too late" },
        cookie
      )
      expect(late.status).toBe(409)
      expect(late.body.code).toBe("PAYMENT_NOT_PENDING")
    } finally {
      await seeded.cleanup()
    }
  })

  it("rejects with a reason and leaves the subscription unpaid", async () => {
    const { cookie } = await signInSuperAdmin()
    const seeded = await seedOrg()
    try {
      const { payment } = await seedPending(seeded, `rev-${seeded.tag}-2`)
      const bad = await post(
        `/platform-payments/${payment.id}/reject`,
        { reason: "x" },
        cookie
      )
      expect(bad.status).toBe(422)
      const r = await post<PlatformPayment>(
        `/platform-payments/${payment.id}/reject`,
        { reason: "Proof does not show our account" },
        cookie
      )
      expect(r.status, JSON.stringify(r.body)).toBe(200)
      expect(r.body.data).toMatchObject({
        status: "rejected",
        rejectReason: "Proof does not show our account",
      })
      const [sub] = await db
        .select()
        .from(subscriptions)
        .where(eq(subscriptions.id, seeded.sub.id))
      expect(sub!.status).toBe("created")
      const nf = await post(`/platform-payments/${NIL}/confirm`, {}, cookie)
      expect(nf.status).toBe(404)
    } finally {
      await seeded.cleanup()
    }
  })
})

describe("bank details setting", () => {
  it("is empty at first, saves valid details, and rejects incomplete ones", async () => {
    const { cookie } = await signInSuperAdmin()
    const empty = await get<{ details: unknown }>(
      "/platform-bank-details",
      cookie
    )
    expect(empty.status, JSON.stringify(empty.body)).toBe(200)
    const bad = await request(
      "PUT",
      "/platform-bank-details",
      { bankName: "B" },
      cookie
    )
    expect(bad.status).toBe(422)
    const saved = await request<{ details: { bankName: string } }>(
      "PUT",
      "/platform-bank-details",
      {
        bankName: "CIB",
        accountName: "Avuny",
        accountNumber: "1001",
        iban: "EG00",
      },
      cookie
    )
    expect(saved.status, JSON.stringify(saved.body)).toBe(200)
    const back = await get<{ details: { bankName: string; iban: string } }>(
      "/platform-bank-details",
      cookie
    )
    expect(back.body.data!.details).toMatchObject({
      bankName: "CIB",
      iban: "EG00",
    })
  })

  it("lists invoices and voids an open one once; refuses pending, paid and unknown invoices", async () => {
    const { cookie } = await signInSuperAdmin()
    const seeded = await seedOrg()
    try {
      const { inv: invoice } = await seedPending(seeded, `void-${seeded.tag}-1`)
      const list = await get<PlatformInvoiceList>(
        `/platform-invoices?orgId=${seeded.org.id}`,
        cookie
      )
      expect(list.status, JSON.stringify(list.body)).toBe(200)
      expect(list.body.data!.items.map((i) => i.id)).toContain(invoice.id)

      const body = { reason: "Issued by mistake" }
      // A pending transfer blocks the void.
      const blocked = await post(
        `/platform-invoices/${invoice.id}/void`,
        body,
        cookie
      )
      expect(blocked.status).toBe(409)
      expect(blocked.body.code).toBe("INVOICE_HAS_PENDING_PAYMENT")

      const other = await seedPending(seeded, `void-${seeded.tag}-2`)
      await post(
        `/platform-payments/${other.payment.id}/reject`,
        {
          reason: "No proof",
        },
        cookie
      )
      const voided = await post<PlatformInvoice>(
        `/platform-invoices/${other.inv.id}/void`,
        body,
        cookie
      )
      expect(voided.status, JSON.stringify(voided.body)).toBe(200)
      expect(voided.body.data!.status).toBe("void")
      const again = await post<PlatformInvoice>(
        `/platform-invoices/${other.inv.id}/void`,
        body,
        cookie
      )
      expect(again.status).toBe(200)

      const missing = await post(`/platform-invoices/${NIL}/void`, body, cookie)
      expect(missing.status).toBe(404)
      expect(missing.body.code).toBe("INVOICE_NOT_FOUND")
    } finally {
      await seeded.cleanup()
    }
  })

  it("exports payments and invoices as CSV and returns per-currency metrics", async () => {
    const { cookie } = await signInSuperAdmin()
    const seeded = await seedOrg()
    try {
      await seedPending(seeded, `csv-${seeded.tag}-1`)
      const pay = await get<{ rowCount: number; content: string }>(
        "/platform-billing-export?kind=payments",
        cookie
      )
      expect(pay.status, JSON.stringify(pay.body)).toBe(200)
      expect(pay.body.data!.rowCount).toBeGreaterThanOrEqual(1)
      expect(pay.body.data!.content.split("\r\n")[0]).toContain("amount_minor")
      const inv = await get<{ rowCount: number; content: string }>(
        "/platform-billing-export?kind=invoices&status=open",
        cookie
      )
      expect(inv.status).toBe(200)
      expect(inv.body.data!.content).toContain(seeded.org.code)

      const m = await get<{
        pendingPayments: number
        openInvoices: { currency: string; count: number; totalMinor: number }[]
      }>("/platform-billing-metrics", cookie)
      expect(m.status, JSON.stringify(m.body)).toBe(200)
      expect(m.body.data!.pendingPayments).toBeGreaterThanOrEqual(1)
      const egp = m.body.data!.openInvoices.find((r) => r.currency === "EGP")
      expect(egp!.totalMinor).toBeGreaterThanOrEqual(90000)
    } finally {
      await seeded.cleanup()
    }
  })

  it("stores legal details as data, drops empty fields and starts empty", async () => {
    const { cookie } = await signInSuperAdmin()
    const start = await get<{ details: Record<string, string> }>(
      "/platform-legal-details",
      cookie
    )
    expect(start.status, JSON.stringify(start.body)).toBe(200)
    expect(start.body.data!.details).toEqual({})
    const saved = await request<{ details: Record<string, string> }>(
      "PUT",
      "/platform-legal-details",
      { legalName: "Avuny LLC", taxNumber: "123-456", address: "" },
      cookie
    )
    expect(saved.status, JSON.stringify(saved.body)).toBe(200)
    const back = await get<{ details: Record<string, string> }>(
      "/platform-legal-details",
      cookie
    )
    expect(back.body.data!.details).toEqual({
      legalName: "Avuny LLC",
      taxNumber: "123-456",
    })
  })
})

/**
 * A5-01a: when a gateway reports a payment failed, the panel has to be able to say why. The reason
 * is kept on `payments.meta.providerFailure` and returned on the payment row.
 */
describe("failed payments keep the gateway's reason (A5-01a)", () => {
  it("stores the reason from the event and returns it on the payment row", async () => {
    const { cookie } = await signInSuperAdmin()
    const seeded = await seedOrg()
    try {
      const { payment } = await seedPending(seeded, `fail-${seeded.tag}-1`)
      await db
        .update(payments)
        .set({ provider: "fake", providerRef: `sess-${seeded.tag}` })
        .where(eq(payments.id, payment.id))
      const [ev] = await db
        .insert(providerEvents)
        .values({
          provider: "fake",
          eventId: `evt-fail-${seeded.tag}`,
          type: "payment_failed",
          outcome: "unmatched",
          payload: {
            type: "payment_failed",
            eventId: `evt-fail-${seeded.tag}`,
            providerPaymentRef: `sess-${seeded.tag}`,
            occurredAt: new Date().toISOString(),
            reason: "card_declined: insufficient funds",
          },
        })
        .returning()

      const applied = await post<{ outcome: string }>(
        `/platform-provider-events/${ev!.id}/replay`,
        undefined,
        cookie
      )
      expect(applied.status, JSON.stringify(applied.body)).toBe(200)
      expect(applied.body.data!.outcome).toBe("applied")

      const list = await get<PlatformPaymentList>(
        "/platform-payments?status=failed",
        cookie
      )
      expect(list.status, JSON.stringify(list.body)).toBe(200)
      const row = list.body.data!.items.find((i) => i.id === payment.id)
      expect(row, "the failed payment is listed").toBeTruthy()
      expect(row!.failureReason).toBe("card_declined: insufficient funds")
      expect(row!.failedAt).toBeTruthy()

      // The invoice stays open so the buyer can try again.
      const [inv] = await db
        .select()
        .from(invoices)
        .where(eq(invoices.id, payment.invoiceId))
      expect(inv!.status).toBe("open")
    } finally {
      await db.delete(providerEvents).where(eq(providerEvents.provider, "fake"))
      await seeded.cleanup()
    }
  })
})

/**
 * A5-01a: the gateway's failure text is third-party input. It is bounded, flattened and stripped of
 * credentials on the way in, so neither the stored row nor the API carries a key or a wall of text.
 */
describe("provider failure text is bounded and redacted (A5-01a)", () => {
  it("cuts the reason to 300 characters and redacts a key the gateway echoed back", async () => {
    const { cookie } = await signInSuperAdmin()
    const seeded = await seedOrg()
    try {
      const { payment } = await seedPending(seeded, `fail-long-${seeded.tag}-1`)
      await db
        .update(payments)
        .set({ provider: "fake", providerRef: `sess2-${seeded.tag}` })
        .where(eq(payments.id, payment.id))
      const reason = `card_declined: sk_live_abcd1234efgh5678 token=abc123 ${"padding ".repeat(200)}`
      const [ev] = await db
        .insert(providerEvents)
        .values({
          provider: "fake",
          eventId: `evt-fail-long-${seeded.tag}`,
          type: "payment_failed",
          outcome: "unmatched",
          payload: {
            type: "payment_failed",
            eventId: `evt-fail-long-${seeded.tag}`,
            providerPaymentRef: `sess2-${seeded.tag}`,
            occurredAt: new Date().toISOString(),
            reason,
          },
        })
        .returning()

      const applied = await post<{ outcome: string }>(
        `/platform-provider-events/${ev!.id}/replay`,
        undefined,
        cookie
      )
      expect(applied.status, JSON.stringify(applied.body)).toBe(200)
      expect(applied.body.data!.outcome).toBe("applied")

      const [row] = await db
        .select()
        .from(payments)
        .where(eq(payments.id, payment.id))
      const stored = (
        row!.meta as {
          providerFailure?: { reason?: string | null; truncated?: boolean }
        }
      ).providerFailure
      expect(stored!.reason!.length).toBeLessThanOrEqual(300)
      expect(stored!.reason!.endsWith("…")).toBe(true)
      expect(stored!.truncated).toBe(true)
      expect(stored!.reason).not.toContain("sk_live_")
      expect(stored!.reason).not.toContain("abc123")
      expect(stored!.reason).toContain("[redacted]")

      const list = await get<PlatformPaymentList>(
        "/platform-payments?status=failed",
        cookie
      )
      expect(list.status, JSON.stringify(list.body)).toBe(200)
      const dto = list.body.data!.items.find((i) => i.id === payment.id)
      expect(dto!.failureReason!.length).toBeLessThanOrEqual(300)
      expect(dto!.failureReason).not.toContain("sk_live_")
      expect(dto!.failureReason).toContain("[redacted]")
    } finally {
      await db.delete(providerEvents).where(eq(providerEvents.provider, "fake"))
      await seeded.cleanup()
    }
  })
})

/**
 * A5-01b (PA-R13): the payments list pages server-side with a keyset cursor and searches by
 * organization name or code, so the panel never loads the whole table.
 */
describe("payments list paging and search (A5-01b)", () => {
  it("pages newest-first with a cursor, searches by organization, and refuses a bad cursor", async () => {
    const { cookie } = await signInSuperAdmin()
    const alpha = await seedOrg()
    const beta = await seedOrg()
    try {
      const a1 = await seedPending(alpha, `pg-a1-${alpha.tag}`)
      const a2 = await seedPending(alpha, `pg-a2-${alpha.tag}`)
      const b1 = await seedPending(beta, `pg-b1-${beta.tag}`)
      // Pin createdAt so the keyset order does not depend on how fast the seed ran.
      const at = (h: number, m: number) =>
        new Date(Date.UTC(2026, 11, 1, h, m, 0))
      await db
        .update(payments)
        .set({ createdAt: at(9, 0) })
        .where(eq(payments.id, a1.payment.id))
      await db
        .update(payments)
        .set({ createdAt: at(9, 30) })
        .where(eq(payments.id, a2.payment.id))
      await db
        .update(payments)
        .set({ createdAt: at(10, 0) })
        .where(eq(payments.id, b1.payment.id))

      const first = await get<PlatformPaymentList>(
        "/platform-payments?limit=2",
        cookie
      )
      expect(first.status, JSON.stringify(first.body)).toBe(200)
      expect(first.body.data!.items.map((i) => i.id)).toEqual([
        b1.payment.id,
        a2.payment.id,
      ])
      expect(first.body.data!.nextCursor).toBeTruthy()

      const second = await get<PlatformPaymentList>(
        `/platform-payments?limit=2&cursor=${encodeURIComponent(first.body.data!.nextCursor!)}`,
        cookie
      )
      expect(second.status, JSON.stringify(second.body)).toBe(200)
      expect(second.body.data!.items.map((i) => i.id)).toEqual([a1.payment.id])
      expect(second.body.data!.nextCursor).toBeNull()

      const byName = await get<PlatformPaymentList>(
        `/platform-payments?search=${encodeURIComponent(`Org Test ${alpha.tag}`)}`,
        cookie
      )
      expect(byName.status, JSON.stringify(byName.body)).toBe(200)
      expect(byName.body.data!.items.map((i) => i.id).sort()).toEqual(
        [a1.payment.id, a2.payment.id].sort()
      )

      const byCode = await get<PlatformPaymentList>(
        `/platform-payments?search=${encodeURIComponent(beta.org.code)}`,
        cookie
      )
      expect(byCode.status, JSON.stringify(byCode.body)).toBe(200)
      expect(byCode.body.data!.items.map((i) => i.id)).toEqual([b1.payment.id])

      const bad = await get<PlatformPaymentList>(
        "/platform-payments?cursor=not-a-cursor",
        cookie
      )
      expect(bad.status, JSON.stringify(bad.body)).toBe(422)
      expect(bad.body.code).toBe("INVALID_CURSOR")

      // A cursor that decodes to a timestamp and a non-uuid id must be refused here, not by
      // Postgres: an invalid uuid input would surface as a 500.
      const forged = Buffer.from("2026-12-01T09:00:00.000Z|abc").toString(
        "base64url"
      )
      const forgedRes = await get<PlatformPaymentList>(
        `/platform-payments?cursor=${forged}`,
        cookie
      )
      expect(forgedRes.status, JSON.stringify(forgedRes.body)).toBe(422)
      expect(forgedRes.body.code).toBe("INVALID_CURSOR")
    } finally {
      await alpha.cleanup()
      await beta.cleanup()
    }
  })
})

/**
 * Gate A5: a failed payment and a refund are handled entirely from the panel. The whole flow runs
 * over the platform routes, the way a support admin would drive it, with no direct database writes
 * except the gateway events a webhook would have delivered.
 */
describe("Gate A5 acceptance (panel only)", () => {
  it("shows why a payment failed, past-dues the subscription, voids the invoice, refunds once", async () => {
    const { cookie } = await signInSuperAdmin()
    const seeded = await seedOrg()
    const delivered: string[] = []
    /**
     * A gateway event as the webhook would have stored it, before it matched anything. The provider
     * matters: `apply` matches a subscription on both the provider and its reference, so a renewal
     * event has to name the provider the subscription was created under.
     */
    const deliver = async (
      event: Record<string, unknown>,
      provider = "fake"
    ) => {
      const [row] = await db
        .insert(providerEvents)
        .values({
          provider,
          eventId: event.eventId as string,
          type: event.type as string,
          outcome: "unmatched",
          payload: event,
        })
        .returning()
      delivered.push(row!.id)
      return row!
    }
    try {
      // 1. The first invoice is paid, which makes the subscription live.
      const first = await seedPending(seeded, `gate-${seeded.tag}-1`)
      await db
        .update(payments)
        .set({ provider: "fake", providerRef: `gate-first-${seeded.tag}` })
        .where(eq(payments.id, first.payment.id))
      const paid = await post<PlatformPayment>(
        `/platform-payments/${first.payment.id}/confirm`,
        {},
        cookie
      )
      expect(paid.status, JSON.stringify(paid.body)).toBe(200)
      expect(paid.body.data!.status).toBe("succeeded")
      let [sub] = await db
        .select()
        .from(subscriptions)
        .where(eq(subscriptions.id, seeded.sub.id))
      expect(sub!.status, "the paid invoice makes the subscription live").toBe(
        "active"
      )

      // 2. The renewal's checkout is declined. The panel has to be able to say why.
      const second = await seedPending(seeded, `gate-${seeded.tag}-2`)
      await db
        .update(payments)
        .set({ provider: "fake", providerRef: `gate-second-${seeded.tag}` })
        .where(eq(payments.id, second.payment.id))
      const declined = await deliver({
        type: "payment_failed",
        eventId: `evt-gate-checkout-${seeded.tag}`,
        providerPaymentRef: `gate-second-${seeded.tag}`,
        occurredAt: new Date().toISOString(),
        reason: "card_declined: insufficient funds",
      })
      const replayed = await post<{ outcome: string }>(
        `/platform-provider-events/${declined.id}/replay`,
        undefined,
        cookie
      )
      expect(replayed.status, JSON.stringify(replayed.body)).toBe(200)
      expect(replayed.body.data!.outcome).toBe("applied")

      const failedList = await get<PlatformPaymentList>(
        "/platform-payments?status=failed",
        cookie
      )
      expect(failedList.status, JSON.stringify(failedList.body)).toBe(200)
      const failedRow = failedList.body.data!.items.find(
        (i) => i.id === second.payment.id
      )
      expect(failedRow, "the declined payment is listed as failed").toBeTruthy()
      expect(failedRow!.failureReason).toBe("card_declined: insufficient funds")

      // 3. The renewal itself failed, so the subscription goes past_due under the policy.
      const renewal = await deliver(
        {
          type: "payment_failed",
          eventId: `evt-gate-renewal-${seeded.tag}`,
          providerSubscriptionRef: seeded.sub.providerSubscriptionRef,
          occurredAt: new Date(Date.now() + 60_000).toISOString(),
          reason: "card_declined: insufficient funds",
        },
        // The subscription's own provider, which the seed sets to manual_transfer.
        seeded.sub.provider!
      )
      const renewalApplied = await post<{ outcome: string }>(
        `/platform-provider-events/${renewal.id}/replay`,
        undefined,
        cookie
      )
      expect(renewalApplied.status, JSON.stringify(renewalApplied.body)).toBe(
        200
      )
      expect(renewalApplied.body.data!.outcome).toBe("applied")
      ;[sub] = await db
        .select()
        .from(subscriptions)
        .where(eq(subscriptions.id, seeded.sub.id))
      expect(sub!.status, "a failed renewal past-dues the subscription").toBe(
        "past_due"
      )

      // 4. The admin voids the invoice the declined payment was for, with a reason.
      const voided = await post<PlatformInvoice>(
        `/platform-invoices/${second.inv.id}/void`,
        { reason: "Declined twice, reissued next period" },
        cookie
      )
      expect(voided.status, JSON.stringify(voided.body)).toBe(200)
      expect(voided.body.data!.status).toBe("void")
      expect(voided.body.data!.voidedAt).toBeTruthy()

      // 5. The money that did arrive is refunded once, under a key the admin's client chose.
      const refundBody = {
        reason: "Downgraded mid-period",
        idempotencyKey: `gate-refund-${seeded.tag}`,
      }
      const refunded = await post<PlatformPayment>(
        `/platform-payments/${first.payment.id}/refund`,
        refundBody,
        cookie
      )
      expect(refunded.status, JSON.stringify(refunded.body)).toBe(200)
      expect(refunded.body.data).toMatchObject({
        status: "refunded",
        refundReason: "Downgraded mid-period",
      })
      const again = await post<PlatformPayment>(
        `/platform-payments/${first.payment.id}/refund`,
        refundBody,
        cookie
      )
      expect(again.status, JSON.stringify(again.body)).toBe(200)
      expect(again.body.data!.refundedAt).toBe(refunded.body.data!.refundedAt)
      expect(again.body.data!.status).toBe("refunded")
    } finally {
      // Only the events this case delivered: a provider-wide delete would take the next test's rows
      // with it, and the renewal event carries the subscription's provider, not the fake one.
      if (delivered.length > 0)
        await db
          .delete(providerEvents)
          .where(inArray(providerEvents.id, delivered))
      await seeded.cleanup()
    }
  })
})
