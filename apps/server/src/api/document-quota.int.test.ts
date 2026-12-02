import { randomUUID } from "node:crypto"
import { beforeAll, describe, expect, it } from "vitest"

import {
  and,
  documentUsageLedger,
  eq,
  organizationEntitlements,
  sql,
} from "@avuny/db"
import {
  consumeDocumentQuota,
  getEntitlementSnapshot,
  readUsage,
} from "@avuny/entitlements"

import { db } from "./db.js"
import {
  createTestApp,
  createUserWithOrganization,
} from "./test-support/index.js"

const KEY = "limit.sales_invoices_per_month"
const OTHER = "limit.vendor_bills_per_month"
const AT = new Date("2026-12-10T12:00:00Z")

describe("document quota service (real database)", () => {
  let orgId: string

  beforeAll(async () => {
    const t = await createTestApp()
    const { org } = await createUserWithOrganization(t.app)
    orgId = org.id
    await getEntitlementSnapshot(db, orgId)
    await db
      .update(organizationEntitlements)
      .set({
        resolved: sql`jsonb_set(resolved, '{limits}', coalesce(resolved->'limits', '{}'::jsonb) || ${JSON.stringify(
          { [KEY]: 1000, [OTHER]: 1000 }
        )}::jsonb)`,
      })
      .where(eq(organizationEntitlements.orgId, orgId))
  })

  it("refuses a type with no limit in the snapshot, never unlimited", async () => {
    await db
      .update(organizationEntitlements)
      .set({
        resolved: sql`jsonb_set(resolved, '{limits}', (resolved->'limits') - 'limit.sales_credit_notes_per_month')`,
      })
      .where(eq(organizationEntitlements.orgId, orgId))
    const r = await consumeDocumentQuota(db, {
      orgId,
      quotaKey: "limit.sales_credit_notes_per_month",
      documentId: randomUUID(),
      createdAt: AT,
      timezone: "UTC",
    })
    expect(r).toMatchObject({ ok: false, limit: 0 })
  })

  it("counts a document once and ignores a retry of the same document", async () => {
    const documentId = randomUUID()
    const first = await consumeDocumentQuota(db, {
      orgId,
      quotaKey: KEY,
      documentId,
      createdAt: AT,
      timezone: "UTC",
    })
    expect(first).toMatchObject({ ok: true, duplicate: false, used: 1 })
    const retry = await consumeDocumentQuota(db, {
      orgId,
      quotaKey: KEY,
      documentId,
      createdAt: AT,
      timezone: "UTC",
    })
    expect(retry).toMatchObject({ ok: true, duplicate: true, used: 1 })
    expect(await readUsage(db, orgId, KEY, "2026-12")).toBe(1)
  })

  it("keeps each document type on its own counter", async () => {
    await consumeDocumentQuota(db, {
      orgId,
      quotaKey: OTHER,
      documentId: randomUUID(),
      createdAt: AT,
      timezone: "UTC",
    })
    expect(await readUsage(db, orgId, OTHER, "2026-12")).toBe(1)
    expect(await readUsage(db, orgId, KEY, "2026-12")).toBe(1)
  })

  it("puts the document in the month of its first save in the organization timezone", async () => {
    const documentId = randomUUID()
    // 22:30 UTC on 31 Dec is already January in Cairo.
    await consumeDocumentQuota(db, {
      orgId,
      quotaKey: KEY,
      documentId,
      createdAt: new Date("2026-12-31T22:30:00Z"),
      timezone: "Africa/Cairo",
    })
    const [row] = await db
      .select({ period: documentUsageLedger.period })
      .from(documentUsageLedger)
      .where(
        and(
          eq(documentUsageLedger.orgId, orgId),
          eq(documentUsageLedger.documentId, documentId)
        )
      )
    expect(row?.period).toBe("2027-01")
  })

  it("records a historical migration document without raising the counter", async () => {
    const before = await readUsage(db, orgId, KEY, "2026-11")
    const r = await consumeDocumentQuota(db, {
      orgId,
      quotaKey: KEY,
      documentId: randomUUID(),
      createdAt: new Date("2026-11-05T10:00:00Z"),
      timezone: "UTC",
      source: "historical_migration",
    })
    expect(r.ok).toBe(true)
    expect(await readUsage(db, orgId, KEY, "2026-11")).toBe(before)
  })

  it("does not count twice under parallel retries of one document", async () => {
    const documentId = randomUUID()
    const before = await readUsage(db, orgId, KEY, "2026-12")
    const results = await Promise.all(
      Array.from({ length: 8 }, () =>
        consumeDocumentQuota(db, {
          orgId,
          quotaKey: KEY,
          documentId,
          createdAt: AT,
          timezone: "UTC",
        })
      )
    )
    expect(results.filter((r) => r.ok && !r.duplicate)).toHaveLength(1)
    expect(await readUsage(db, orgId, KEY, "2026-12")).toBe(before + 1)
  })
})

describe("document quota limits (real database)", () => {
  const POS = "limit.pos_sales_per_month"
  let orgId: string

  beforeAll(async () => {
    const t = await createTestApp()
    const { org } = await createUserWithOrganization(t.app)
    orgId = org.id
    await getEntitlementSnapshot(db, orgId)
    await db
      .update(organizationEntitlements)
      .set({
        resolved: sql`jsonb_set(resolved, '{limits}', coalesce(resolved->'limits', '{}'::jsonb) || ${JSON.stringify(
          { [POS]: 2 }
        )}::jsonb)`,
      })
      .where(eq(organizationEntitlements.orgId, orgId))
  })

  const create = (extra: Record<string, unknown> = {}) =>
    consumeDocumentQuota(db, {
      orgId,
      quotaKey: POS,
      documentId: randomUUID(),
      createdAt: AT,
      timezone: "UTC",
      ...extra,
    })

  it("refuses the document that goes over the limit and leaves no ledger row", async () => {
    expect(await create()).toMatchObject({ ok: true, used: 1 })
    expect(await create()).toMatchObject({ ok: true, used: 2 })
    const documentId = randomUUID()
    const refused = await create({ documentId })
    expect(refused).toEqual({ ok: false, limit: 2, used: 2 })
    const rows = await db
      .select({ id: documentUsageLedger.id })
      .from(documentUsageLedger)
      .where(eq(documentUsageLedger.documentId, documentId))
    expect(rows).toHaveLength(0)
    expect(await readUsage(db, orgId, POS, "2026-12")).toBe(2)
  })

  it("accepts an offline sale over the limit, flags it and keeps online creation blocked", async () => {
    const documentId = randomUUID()
    const accepted = await create({
      documentId,
      source: "pos_sync",
      allowOverage: true,
    })
    expect(accepted).toMatchObject({ ok: true, overLimit: true, used: 3 })
    const [row] = await db
      .select({ overLimit: documentUsageLedger.overLimit })
      .from(documentUsageLedger)
      .where(eq(documentUsageLedger.documentId, documentId))
    expect(row?.overLimit).toBe(true)
    const online = await create()
    expect(online.ok).toBe(false)
  })

  it("a retry of the accepted offline sale counts nothing more", async () => {
    const documentId = randomUUID()
    await create({ documentId, source: "pos_sync", allowOverage: true })
    const used = await readUsage(db, orgId, POS, "2026-12")
    const retry = await create({
      documentId,
      source: "pos_sync",
      allowOverage: true,
    })
    expect(retry).toMatchObject({ ok: true, duplicate: true, overLimit: true })
    expect(await readUsage(db, orgId, POS, "2026-12")).toBe(used)
  })

  it("never lets parallel creations pass the limit in a fresh month", async () => {
    const at = new Date("2027-02-10T12:00:00Z")
    const results = await Promise.all(
      Array.from({ length: 10 }, () => create({ createdAt: at }))
    )
    expect(results.filter((r) => r.ok)).toHaveLength(2)
    expect(await readUsage(db, orgId, POS, "2027-02")).toBe(2)
  })
})
