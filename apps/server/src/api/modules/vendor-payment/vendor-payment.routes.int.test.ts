import { beforeAll, describe, expect, it } from "vitest"
import { randomUUID } from "node:crypto"
import { recomputeEntitlements } from "@avuny/entitlements"
import { organizationEntitlementOverrides, organizationModules, vendorBills, vendorPayments } from "@avuny/db"
import { and, eq } from "drizzle-orm"
import type { VendorPaymentDto, VendorPaymentListResponse } from "@avuny/contracts/vendor-payment"
import { VendorPaymentErrorCode } from "@avuny/contracts/vendor-payment"
import {
  createTestApp,
  createUserWithOrganization,
  expectFailure,
  expectOk,
  type TestApp,
} from "../../test-support/index.js"
import { insertDashboardBills } from "../../test-support/dashboard-bills.js"

/**
 * Scope: authentication, tenancy, validation, list and unknown ids.
 * The full bill -> payment -> post -> reverse journey needs a seeded catalog and is covered by the
 * production smoke run recorded in docs/modules/vendor-payment-payment/PROGRESS.md (and open in TEST-PLAN.md).
 */
describe("vendor-payment routes (integration)", () => {
  let t: TestApp
  const nil = "00000000-0000-0000-0000-000000000000"

  beforeAll(async () => {
    t = await createTestApp()
  })

  it("rejects unauthenticated requests", async () => {
    const base = `/vendorPayment/organizations/${nil}/vendor-payments`
    expectFailure(await t.anonymous.get(base), 401)
    expectFailure(await t.anonymous.post(base, { json: {} }), 401)
    expectFailure(await t.anonymous.post(`${base}/${nil}/post`), 401)
  })

  it("lists an empty page", async () => {
    const { owner, org } = await createUserWithOrganization(t.app)
    const list = expectOk(await owner.api.get<VendorPaymentListResponse>(`/vendorPayment/organizations/${org.id}/vendor-payments`), 200)
    expect(list.items).toEqual([])
  })

  it("returns 404 for an unknown payment", async () => {
    const { owner, org } = await createUserWithOrganization(t.app)
    const base = `/vendorPayment/organizations/${org.id}/vendor-payments`
    expectFailure(await owner.api.get(`${base}/${randomUUID()}`), 404, VendorPaymentErrorCode.VENDOR_PAYMENT_NOT_FOUND)
    expectFailure(await owner.api.post(`${base}/${randomUUID()}/post`), 404, VendorPaymentErrorCode.VENDOR_PAYMENT_NOT_FOUND)
  })

  it("validates create bodies with 422", async () => {
    const { owner, org } = await createUserWithOrganization(t.app)
    const base = `/vendorPayment/organizations/${org.id}/vendor-payments`
    expectFailure(await owner.api.post(base, { json: {} }), 422)
    expectFailure(await owner.api.post(base, { json: { partyId: randomUUID(), paymentDate: "2026-11-26", method: "bank", allocations: [] } }), 422)
    expectFailure(await owner.api.post(base, { json: { partyId: "nope", paymentDate: "26/11/2026", method: "bank", allocations: [] } }), 422)
    // #1649: the idempotency key is optional, but a short one is a validation error rather than a silent new payment.
    expectFailure(
      await owner.api.post(base, {
        json: { partyId: randomUUID(), paymentDate: "2026-11-26", method: "bank", allocations: [], idempotencyKey: "abc" },
      }),
      422
    )
  })

  it("does not expose another organization's data", async () => {
    const a = await createUserWithOrganization(t.app)
    const b = await createUserWithOrganization(t.app)
    const res = await b.owner.api.get(`/vendorPayment/organizations/${a.org.id}/vendor-payments`)
    expect([403, 404]).toContain(res.status)
    expect(res.body?.success).toBe(false)
  })

  // #1666 review ask: the concurrent claim needs a test that actually takes the unique index, not just the
  // short-key validation above. Two creates with one key, fired together, must leave one row and one id.
  it("resolves two concurrent creates with the same key to one payment", async () => {
    const { owner, org } = await createUserWithOrganization(t.app)
    const { db } = await import("../../db.js")
    await db.insert(organizationEntitlementOverrides).values({
      orgId: org.id,
      key: "module.purchasing",
      kind: "module",
      value: true,
      reason: "vendor payment idempotency test",
    })
    await db.insert(organizationModules).values({ orgId: org.id, moduleKey: "module.purchasing", enabled: true })
    await recomputeEntitlements(db, org.id, { cause: "vendor_payment_idempotency_test" })

    const supplier = expectOk(
      await owner.api.post<{ id: string }>(`/party/organizations/${org.id}/parties`, {
        json: {
          partyType: "ORGANIZATION",
          displayName: "Idempotency Supplier",
          legalName: "Idempotency Supplier Ltd",
          roles: ["VENDOR"],
        },
      }),
      201
    )
    await insertDashboardBills(org.id, supplier.id, org.defaultCurrency, [{ date: "2026-11-20", subtotal: 40000 }])
    const [bill] = await db
      .select({ id: vendorBills.id })
      .from(vendorBills)
      .where(and(eq(vendorBills.orgId, org.id), eq(vendorBills.partyId, supplier.id)))

    const base = `/vendorPayment/organizations/${org.id}/vendor-payments`
    const body = {
      partyId: supplier.id,
      paymentDate: "2026-11-26",
      method: "bank",
      allocations: [{ vendorBillId: bill!.id, amountMinor: "40000" }],
      idempotencyKey: "concurrent-submit-1",
    }
    const [first, second] = await Promise.all([owner.api.post<VendorPaymentDto>(base, { json: body }), owner.api.post<VendorPaymentDto>(base, { json: body })])

    expect([first.status, second.status]).toEqual([201, 201])
    // The success envelope is read defensively: the id may sit on the body or under `data`.
    const idOf = (r: { body?: any }) => r.body?.data?.id ?? r.body?.id
    const firstId = idOf(first)
    expect(firstId).toBeTruthy()
    expect(idOf(second)).toBe(firstId)

    const list = expectOk(await owner.api.get<VendorPaymentListResponse>(base), 200)
    expect(list.items).toHaveLength(1)
    expect(list.items[0]!.id).toBe(firstId)
  })

  // #1713: the dialog mints a new idempotency key every time it opens, so the key alone cannot see a
  // repeat. The same supplier and the same per-bill amounts inside the window is the same payment.
  it("absorbs the same payment recorded again from a reopened dialog", async () => {
    const { owner, org } = await createUserWithOrganization(t.app)
    const { db } = await import("../../db.js")
    await db.insert(organizationEntitlementOverrides).values({
      orgId: org.id,
      key: "module.purchasing",
      kind: "module",
      value: true,
      reason: "vendor payment duplicate test",
    })
    await db.insert(organizationModules).values({ orgId: org.id, moduleKey: "module.purchasing", enabled: true })
    await recomputeEntitlements(db, org.id, { cause: "vendor_payment_duplicate_test" })

    const supplier = expectOk(
      await owner.api.post<{ id: string }>(`/party/organizations/${org.id}/parties`, {
        json: {
          partyType: "ORGANIZATION",
          displayName: "Duplicate Supplier",
          legalName: "Duplicate Supplier Ltd",
          roles: ["VENDOR"],
        },
      }),
      201
    )
    // Large enough that a genuinely separate third payment is still within the outstanding amount.
    await insertDashboardBills(org.id, supplier.id, org.defaultCurrency, [{ date: "2026-11-20", subtotal: 200000 }])
    const [bill] = await db
      .select({ id: vendorBills.id })
      .from(vendorBills)
      .where(and(eq(vendorBills.orgId, org.id), eq(vendorBills.partyId, supplier.id)))

    const base = `/vendorPayment/organizations/${org.id}/vendor-payments`
    const body = {
      partyId: supplier.id,
      paymentDate: "2026-11-26",
      method: "bank",
      allocations: [{ vendorBillId: bill!.id, amountMinor: "40000" }],
    }
    const idOf = (r: { body?: any }) => r.body?.data?.id ?? r.body?.id

    const first = await owner.api.post<VendorPaymentDto>(base, { json: { ...body, idempotencyKey: "reopened-dialog-1" } })
    const second = await owner.api.post<VendorPaymentDto>(base, { json: { ...body, idempotencyKey: "reopened-dialog-2" } })
    expect([first.status, second.status]).toEqual([201, 201])
    expect(idOf(second)).toBe(idOf(first))

    const list = expectOk(await owner.api.get<VendorPaymentListResponse>(base), 200)
    expect(list.items).toHaveLength(1)

    // Once the window has passed the same amounts are a real second payment again.
    await db
      .update(vendorPayments)
      .set({ createdAt: new Date(Date.now() - 6 * 60 * 1000) })
      .where(eq(vendorPayments.id, idOf(first) as string))
    const third = await owner.api.post<VendorPaymentDto>(base, { json: { ...body, idempotencyKey: "reopened-dialog-3" } })
    expect(third.status).toBe(201)
    expect(idOf(third)).not.toBe(idOf(first))
  })
})
