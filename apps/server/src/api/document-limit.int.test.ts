import { beforeAll, describe, expect, it } from "vitest"
import { Hono } from "hono"

import {
  getEntitlementSnapshot,
  readUsage,
  recomputeEntitlements,
} from "@avuny/entitlements"
import { organizationEntitlementOverrides } from "@avuny/db"

import { db } from "./db.js"
import {
  DOCUMENT_LIMIT_KEY,
  createDocumentLimit,
  matchIssuingRoute,
} from "./document-limit.js"
import {
  createTestApp,
  createUserWithOrganization,
} from "./test-support/index.js"

const NOW = new Date("2026-12-15T10:00:00Z")

describe("documents per month limit (real database)", () => {
  let orgId: string
  let status = 200

  const app = () => {
    const a = new Hono()
    a.use(
      "*",
      createDocumentLimit(db, () => NOW)
    )
    a.post(
      "/api/salesInvoice/organizations/:id/sales-invoices/:inv/post",
      (c) => c.json({ ok: status < 400 }, status as 200)
    )
    a.post(
      "/api/customerPayment/organizations/:id/customer-payments/:inv/post",
      (c) => c.json({ ok: true })
    )
    return a
  }
  const id = "11111111-1111-4111-8111-111111111111"
  const post = (a: Hono) =>
    a.request(
      `/api/salesInvoice/organizations/${orgId}/sales-invoices/${id}/post`,
      { method: "POST" }
    )

  beforeAll(async () => {
    const t = await createTestApp()
    const { org } = await createUserWithOrganization(t.app)
    orgId = org.id
    await db.insert(organizationEntitlementOverrides).values({
      orgId,
      key: DOCUMENT_LIMIT_KEY,
      kind: "limit",
      value: 2,
      reason: "document limit test",
    })
    await recomputeEntitlements(db, orgId, { cause: "test" })
  })

  it("matches only issuing post routes", () => {
    expect(
      matchIssuingRoute(
        "POST",
        `/x/organizations/${orgId}/vendor-bills/${id}/post`
      )
    ).toBe(orgId)
    expect(
      matchIssuingRoute(
        "GET",
        `/x/organizations/${orgId}/vendor-bills/${id}/post`
      )
    ).toBeNull()
    expect(
      matchIssuingRoute(
        "POST",
        `/x/organizations/${orgId}/sales-orders/${id}/confirm`
      )
    ).toBe(orgId)
    expect(
      matchIssuingRoute(
        "POST",
        `/x/organizations/${orgId}/purchase-orders/${id}/confirm`
      )
    ).toBe(orgId)
    expect(
      matchIssuingRoute(
        "POST",
        `/x/organizations/${orgId}/sales-orders/${id}/cancel`
      )
    ).toBeNull()
    expect(
      matchIssuingRoute(
        "POST",
        `/x/organizations/${orgId}/customer-payments/${id}/post`
      )
    ).toBeNull()
  })

  it("counts issued documents, refuses over the limit, gives back failures", async () => {
    expect(
      (await getEntitlementSnapshot(db, orgId)).limits[DOCUMENT_LIMIT_KEY]
    ).toBe(2)
    const a = app()
    expect((await post(a)).status).toBe(200)
    status = 409
    expect((await post(a)).status).toBe(409)
    expect(await readUsage(db, orgId, DOCUMENT_LIMIT_KEY, "2026-12")).toBe(1)
    status = 200
    expect((await post(a)).status).toBe(200)
    const over = await post(a)
    expect(over.status).toBe(403)
    expect(((await over.json()) as { code: string }).code).toBe("LIMIT_REACHED")
    expect(await readUsage(db, orgId, DOCUMENT_LIMIT_KEY, "2026-12")).toBe(2)
  })

  it("does not count other routes", async () => {
    const r = await app().request(
      `/api/customerPayment/organizations/${orgId}/customer-payments/${id}/post`,
      { method: "POST" }
    )
    expect(r.status).toBe(200)
    expect(await readUsage(db, orgId, DOCUMENT_LIMIT_KEY, "2026-12")).toBe(2)
  })
})
