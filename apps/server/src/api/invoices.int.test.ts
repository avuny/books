import { beforeAll, describe, expect, it } from "vitest"
import { eq } from "drizzle-orm"
import {
  confirmPayment,
  createDraftInvoice,
  InvoiceError,
  issueInvoice,
  rejectPayment,
  submitPayment,
  voidInvoice,
} from "@avuny/entitlements"
import { invoices, payments } from "@avuny/db"
import {
  createTestApp,
  createUserWithOrganization,
} from "./test-support/index.js"

/** S6-03: per-organization numbering, payments and idempotent settlement (real database). */
describe("invoices and payments (real database)", () => {
  let db: typeof import("./db.js").db
  const tag = `inv${Date.now()}`

  const newOrg = async () => {
    const app = await createTestApp()
    return (await createUserWithOrganization(app.app)).org.id
  }
  const draft = (orgId: string, amount = 50000) =>
    createDraftInvoice(db, {
      orgId,
      currency: "EGP",
      lines: [{ description: "Pro, monthly", unitAmountMinor: amount }],
    })

  beforeAll(async () => {
    await createTestApp()
    db = (await import("./db.js")).db
  })

  it("numbers per organization without gaps and keeps orgs apart", async () => {
    const a = await newOrg()
    const b = await newOrg()
    const a1 = await issueInvoice(db, (await draft(a)).id)
    const a2 = await issueInvoice(db, (await draft(a)).id)
    const b1 = await issueInvoice(db, (await draft(b)).id)
    expect([a1.number, a2.number, b1.number]).toEqual([
      "INV-000001",
      "INV-000002",
      "INV-000001",
    ])
    await expect(issueInvoice(db, a1.id)).rejects.toMatchObject({
      code: "INVOICE_NOT_DRAFT",
    })
  })

  it("settles once, even when confirmed twice, and pays a zero invoice at issue", async () => {
    const org = await newOrg()
    const inv = await issueInvoice(db, (await draft(org)).id)
    const key = `${tag}-k1`
    const first = await submitPayment(db, {
      invoiceId: inv.id,
      provider: "manual_transfer",
      idempotencyKey: key,
      transferReference: "TRX-1",
    })
    const again = await submitPayment(db, {
      invoiceId: inv.id,
      provider: "manual_transfer",
      idempotencyKey: key,
    })
    expect(first.created).toBe(true)
    expect(again.created).toBe(false)
    expect(again.payment.id).toBe(first.payment.id)

    const s1 = await confirmPayment(db, first.payment.id)
    const s2 = await confirmPayment(db, first.payment.id)
    expect(s1).toMatchObject({ changed: true, invoicePaid: true })
    expect(s2).toMatchObject({ changed: false, invoicePaid: true })
    const [row] = await db
      .select()
      .from(invoices)
      .where(eq(invoices.id, inv.id))
    expect(row).toMatchObject({ status: "paid", amountPaidMinor: 50000 })

    const free = await issueInvoice(db, (await draft(org, 0)).id)
    expect(free.status).toBe("paid")
  })

  it("rejects a payment with a reason, keeps the invoice open, and voids only unpaid invoices", async () => {
    const org = await newOrg()
    const inv = await issueInvoice(db, (await draft(org)).id)
    const { payment } = await submitPayment(db, {
      invoiceId: inv.id,
      provider: "manual_transfer",
      idempotencyKey: `${tag}-k2`,
    })
    const r = await rejectPayment(db, payment.id, "Proof unreadable")
    expect(r.changed).toBe(true)
    const [p] = await db
      .select()
      .from(payments)
      .where(eq(payments.id, payment.id))
    expect(p).toMatchObject({
      status: "rejected",
      rejectReason: "Proof unreadable",
    })
    await expect(confirmPayment(db, payment.id)).rejects.toBeInstanceOf(
      InvoiceError
    )
    const [still] = await db
      .select()
      .from(invoices)
      .where(eq(invoices.id, inv.id))
    expect(still!.status).toBe("open")
    expect((await voidInvoice(db, inv.id)).status).toBe("void")

    const paidInv = await issueInvoice(db, (await draft(org)).id)
    const sp = await submitPayment(db, {
      invoiceId: paidInv.id,
      provider: "manual_transfer",
      idempotencyKey: `${tag}-k3`,
    })
    await confirmPayment(db, sp.payment.id)
    await expect(voidInvoice(db, paidInv.id)).rejects.toBeInstanceOf(
      InvoiceError
    )
  })
})
