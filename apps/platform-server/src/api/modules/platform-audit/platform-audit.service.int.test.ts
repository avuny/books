import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { eq } from "@avuny/db"
import { platformAdmins, platformAuditEvents } from "@avuny/db"
import { db } from "../../db.js"
import { exportPlatformAudit, listPlatformAudit } from "./platform-audit.service.js"
import { writePlatformAudit } from "../platform-auth/platform-auth.audit.js"

/**
 * A7-01b audit export. The export reads whole tables under the list's filters, so the assertions
 * check that this fixture's rows are the ones in the file, that the date bounds bound it, that a
 * credential-looking key is masked on the way out, and that the file is not silently a page.
 */
const tag = Date.now()
const NOW = new Date("2026-12-10T10:00:00Z")
const DAY = 86_400_000
const resource = `platform-audit-export-${tag}`
const otherResource = `platform-audit-other-${tag}`
const adminEmail = `audit-export-${tag}@example.com`
let adminId = ""

const insertEvent = async (values: {
  occurredAt: Date
  resourceName: string
  action?: string
  before?: Record<string, unknown> | null
  after?: Record<string, unknown> | null
}) => {
  const [row] = await db
    .insert(platformAuditEvents)
    .values({
      occurredAt: values.occurredAt,
      adminId,
      action: values.action ?? "created",
      resource: values.resourceName,
      resourceId: `res-${tag}`,
      before: values.before ?? null,
      after: values.after ?? null,
      ipAddress: "203.0.113.7",
    })
    .returning()
  return row!
}

beforeAll(async () => {
  const [admin] = await db
    .insert(platformAdmins)
    .values({
      email: adminEmail,
      name: "Audit Export Fixture",
      passwordHash: "$2a$10$fixturefixturefixturefixturefixturefixturefixturefixture",
    })
    .returning()
  adminId = admin!.id

  await insertEvent({
    occurredAt: new Date(NOW.getTime() - 10 * DAY),
    resourceName: resource,
    after: { name: "outside the window" },
  })
  await insertEvent({
    occurredAt: new Date(NOW.getTime() - 2 * DAY),
    resourceName: resource,
    after: { name: "inside", apiKey: "super-secret-value-1234" },
  })
  await insertEvent({
    occurredAt: new Date(NOW.getTime() - 1 * DAY),
    resourceName: otherResource,
    action: "updated",
    before: { status: "invited" },
    after: { status: "active" },
  })
})

/**
 * Only the admin row is cleaned up. `platform_audit_events` is append-only at the database level and
 * the trigger refuses DELETE, which is the point of the table: the fixture's events stay behind the
 * unique `resource` tag, so every assertion above filters to its own rows and none of them counts
 * what another run left.
 */
afterAll(async () => {
  if (adminId) {
    await db.delete(platformAdmins).where(eq(platformAdmins.id, adminId))
  }
})

describe("exportPlatformAudit", () => {
  it("writes the filtered rows, masks credential-looking keys and names the file", async () => {
    const result = await exportPlatformAudit(db, { resource })
    expect(result.success).toBe(true)
    if (!result.success) return
    const file = result.data

    expect(file.fileName).toMatch(/^platform-audit-\d{4}-\d{2}-\d{2}\.csv$/)
    expect(file.contentType).toBe("text/csv")
    expect(file.rowCount).toBe(2)

    const lines = file.content.trimEnd().split("\r\n")
    expect(lines[0]).toBe(
      "id,occurred_at,admin_email,action,resource,resource_id,ip_address,before,after"
    )
    expect(lines).toHaveLength(3)
    expect(file.content).toContain(adminEmail)
    expect(file.content).not.toContain("super-secret-value-1234")
    expect(file.content).toContain("***")
  })

  it("bounds the file by from and to", async () => {
    const result = await exportPlatformAudit(db, {
      resource,
      from: new Date(NOW.getTime() - 3 * DAY).toISOString(),
      to: new Date(NOW.getTime() - DAY).toISOString(),
    })
    expect(result.success).toBe(true)
    if (!result.success) return
    expect(result.data.rowCount).toBe(1)
    expect(result.data.content).toContain("inside")
    expect(result.data.content).not.toContain("outside the window")
  })

  it("downloads the same rows the list shows for the same filters", async () => {
    const listed = await listPlatformAudit(db, { resource, limit: 50 })
    const exported = await exportPlatformAudit(db, { resource })
    expect(listed.success && exported.success).toBe(true)
    if (!listed.success || !exported.success) return
    expect(exported.data.rowCount).toBe(listed.data.items.length)
  })

  it("is not the page on screen: a list cursor does not narrow the file", async () => {
    const listed = await listPlatformAudit(db, { resource, limit: 1 })
    expect(listed.success).toBe(true)
    if (!listed.success) return
    // The list pages one row at a time; the export still returns the whole filtered range.
    expect(listed.data.items).toHaveLength(1)
    expect(listed.data.nextBefore).toBeTruthy()
    const exported = await exportPlatformAudit(db, { resource })
    expect(exported.success).toBe(true)
    if (!exported.success) return
    expect(exported.data.rowCount).toBe(2)
  })
})

/**
 * #2142 (BKS-04): the masking lives in the writer now, so this reads the row back
 * from the database rather than trusting the value the writer was handed. The table
 * is append-only, so the row stays behind its own resource tag like the rest.
 */
describe("writePlatformAudit", () => {
  const writeResource = `platform-audit-write-${tag}`
  const secret = "sk_live_51H8xQ2neverstorethis"

  it("stores a secret-shaped snapshot masked, not as passed", async () => {
    await writePlatformAudit(db, {
      adminId,
      action: "updated",
      resource: writeResource,
      resourceId: `res-${tag}`,
      before: { gateway: { apiKey: secret, region: "eu" }, name: "Pro" },
      after: { gateway: { apiKey: `${secret}rotated`, region: "eu" }, name: "Max" },
      ipAddress: "203.0.113.7",
    })

    const [row] = await db
      .select()
      .from(platformAuditEvents)
      .where(eq(platformAuditEvents.resource, writeResource))

    expect(row).toBeTruthy()
    expect(row!.before).toEqual({ gateway: { apiKey: "***", region: "eu" }, name: "Pro" })
    expect(row!.after).toEqual({ gateway: { apiKey: "***", region: "eu" }, name: "Max" })
    expect(JSON.stringify(row)).not.toContain(secret)
    // Ordinary content survives, so the row still says what the action did.
    expect(JSON.stringify(row)).toContain("Max")
    // And so does the identifier it acted on: a masked organization id would make the row useless.
    expect(row!.resourceId).toBe(`res-${tag}`)
  })
})

/**
 * #2236: the read path masked `secretRef` on its key name, so the list and the CSV hid the
 * reference the row holds open. The row is inserted straight into the table, the way the write
 * path leaves it, and both readers are asserted: the reference is shown, a credential-shaped value
 * under another key is still masked, and the file agrees with the screen.
 */
describe("the read path shows a declared reference (#2236)", () => {
  // The exemption is per resource, so this fixture uses the real resource value: a tag-shaped
  // resource name would prove nothing, because an unlisted resource is meant to get no exemption.
  // Rows from other runs and other tests share the resource, so every assertion is scoped to this
  // fixture's own `resource_id`.
  const resourceId = `ref-${tag}`
  const secret = "sk_live_51H8xQ2neverstorethis"

  beforeAll(async () => {
    await db.insert(platformAuditEvents).values({
      occurredAt: NOW,
      adminId,
      action: "created",
      resource: "payment-provider",
      resourceId,
      after: {
        code: "paymob",
        secretRef: "PAYMOB_TEST",
        refStatus: "missing",
        apiKey: secret,
      },
      ipAddress: "203.0.113.7",
    })
  })

  it("shows secretRef in the list and still masks a credential-shaped value", async () => {
    const listed = await listPlatformAudit(db, {
      resource: "payment-provider",
      limit: 200,
    })
    expect(listed.success).toBe(true)
    if (!listed.success) return
    const row = listed.data.items.find((item) => item.resourceId === resourceId)
    expect(row).toBeTruthy()
    expect(row!.after).toMatchObject({
      code: "paymob",
      secretRef: "PAYMOB_TEST",
      refStatus: "missing",
    })
    expect(row!.after!.apiKey).toBe("***")
  })

  it("writes the same reference and the same mask into the CSV", async () => {
    const exported = await exportPlatformAudit(db, { resource: "payment-provider" })
    expect(exported.success).toBe(true)
    if (!exported.success) return
    const line = exported.data.content
      .split("\r\n")
      .find((row) => row.includes(resourceId))
    expect(line).toBeTruthy()
    expect(line).toContain("PAYMOB_TEST")
    expect(line).not.toContain(secret)
  })
})
