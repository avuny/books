import { beforeAll, describe, expect, it } from "vitest"
import { and, eq, isNull } from "drizzle-orm"
import {
  attachmentChunks,
  attachments,
  organizationEntitlements,
  organizations,
  sql,
  units,
} from "@avuny/db"
import { getEntitlementSnapshot, readUsage } from "@avuny/entitlements"
import {
  createTestApp,
  createUserWithOrganization,
  expectFailure,
  expectOk,
  type TestApp,
} from "../../test-support/index.js"
import { runAttachmentRetention } from "./attachment-retention.js"
import { createPostgresAttachmentStore } from "./attachment-store.js"

const PDF = (text: string) =>
  new TextEncoder().encode(`%PDF-1.4\n${text}\n%%EOF`)
const EXE = new Uint8Array([0x4d, 0x5a, 0x90, 0x00, 0x03, 0x00])

type Dto = {
  id: string
  fileName: string
  contentType: string
  sizeBytes: number
}

/**
 * Attachment routes on a real database: upload checks, size and storage limits, soft delete and
 * restore, downloads, the feature switch and tenant isolation between two organizations.
 */
describe("attachment routes (integration)", { timeout: 120_000 }, () => {
  let t: TestApp
  let db: typeof import("../../db.js").db

  beforeAll(async () => {
    t = await createTestApp()
    db = (await import("../../db.js")).db
  })

  async function arrange() {
    const { owner, org } = await createUserWithOrganization(t.app)
    // A fresh test organization has no plan data. Give it the feature and finite starter limits.
    await getEntitlementSnapshot(db, org.id)
    await db
      .update(organizationEntitlements)
      .set({
        resolved: sql`jsonb_set(jsonb_set(resolved, '{features}', coalesce(resolved->'features', '{}'::jsonb) || '{"feature.attachments": true}'::jsonb), '{limits}', coalesce(resolved->'limits', '{}'::jsonb) || ${JSON.stringify(
          {
            "limit.attachment_max_bytes": 10 * 1024 * 1024,
            "limit.storage_bytes": 100 * 1024 * 1024,
          }
        )}::jsonb)`,
      })
      .where(eq(organizationEntitlements.orgId, org.id))
    const category = expectOk(
      await owner.api.post<{ id: string }>(
        `/itemCategory/organizations/${org.id}/item-categories`,
        { json: { name: "Files" } }
      ),
      201
    )
    const [unit] = await db
      .select({ id: units.id })
      .from(units)
      .where(isNull(units.orgId))
      .limit(1)
    const item = expectOk(
      await owner.api.post<{ id: string }>(
        `/item/organizations/${org.id}/items`,
        {
          json: {
            name: "Widget",
            categoryId: category.id,
            baseUnitId: unit!.id,
            canAssembled: false,
            isReturnable: false,
            isInventoryTracked: false,
            isBatchTracked: false,
            isExpiryTracked: false,
            inventoryValuationMethod: "fifo",
            allowNegativeStock: false,
          },
        }
      ),
      201
    )
    const base = `/attachment/organizations/${org.id}/attachments`
    const upload = (name: string, bytes: Uint8Array, targetId = item.id) =>
      owner.api.post<Dto>(base, {
        query: { targetType: "item", targetId, fileName: name },
        raw: bytes,
      })
    return { owner, org, item, base, upload }
  }

  async function setLimits(orgId: string, limits: Record<string, number>) {
    await db
      .update(organizationEntitlements)
      .set({
        resolved: sql`jsonb_set(resolved, '{limits}', coalesce(resolved->'limits', '{}'::jsonb) || ${JSON.stringify(limits)}::jsonb)`,
      })
      .where(eq(organizationEntitlements.orgId, orgId))
  }

  it("rejects unauthenticated requests", async () => {
    expectFailure(
      await t.anonymous.get(
        `/attachment/organizations/${crypto.randomUUID()}/attachments`
      ),
      401
    )
  })

  it("uploads, lists, downloads, soft deletes and restores a file", async () => {
    const { owner, base, item, upload } = await arrange()
    const bytes = PDF("invoice scan")
    const made = expectOk(await upload("scan.pdf", bytes), 201)
    expect(made).toMatchObject({
      fileName: "scan.pdf",
      contentType: "application/pdf",
      sizeBytes: bytes.length,
    })

    const list = () =>
      owner.api.get<{ items: Dto[] }>(base, {
        query: { targetType: "item", targetId: item.id },
      })
    expect(expectOk(await list()).items.map((i) => i.id)).toEqual([made.id])

    const dl = await owner.api.get(`${base}/${made.id}/download`)
    expect(dl.status).toBe(200)
    expect(dl.headers.get("content-disposition")).toContain("attachment")
    expect(dl.headers.get("x-content-type-options")).toBe("nosniff")
    expect(JSON.stringify(dl.body)).toContain("invoice scan")

    expectOk(await owner.api.delete(`${base}/${made.id}`), 200)
    expect(expectOk(await list()).items).toHaveLength(0)
    expectFailure(await owner.api.get(`${base}/${made.id}/download`), 404)

    expectOk(await owner.api.post(`${base}/${made.id}/restore`), 200)
    expect(expectOk(await list()).items).toHaveLength(1)
  })

  it("refuses empty files, disallowed types and unknown or unsupported targets", async () => {
    const { owner, base, upload } = await arrange()
    expectFailure(
      await upload("a.pdf", new Uint8Array()),
      400,
      "ATTACHMENT_EMPTY"
    )
    expectFailure(
      await upload("run.exe", EXE),
      415,
      "ATTACHMENT_TYPE_NOT_ALLOWED"
    )
    expectFailure(
      await upload("x.pdf", PDF("x"), crypto.randomUUID()),
      404,
      "ATTACHMENT_NOT_FOUND"
    )
    expectFailure(
      await owner.api.post(base, {
        query: {
          targetType: "party",
          targetId: crypto.randomUUID(),
          fileName: "a.pdf",
        },
        raw: PDF("x"),
      }),
      422,
      "ATTACHMENT_TARGET_INVALID"
    )
  })

  it("enforces the per-file cap and the storage limit, and the counter does not move on a refusal", async () => {
    const { org, upload } = await arrange()
    const warm = PDF("w")
    expectOk(await upload("warm.pdf", warm), 201) // makes sure the snapshot exists
    await setLimits(org.id, {
      "limit.attachment_max_bytes": 200,
      "limit.storage_bytes": warm.length + 250,
    })
    expectFailure(
      await upload("big.pdf", PDF("x".repeat(300))),
      413,
      "ATTACHMENT_TOO_LARGE"
    )
    expectOk(await upload("a.pdf", PDF("a".repeat(100))), 201)
    expectOk(await upload("b.pdf", PDF("b".repeat(100))), 201)
    const used = await readUsage(db, org.id, "limit.storage_bytes")
    expectFailure(
      await upload("c.pdf", PDF("c".repeat(100))),
      403,
      "LIMIT_REACHED"
    )
    expect(await readUsage(db, org.id, "limit.storage_bytes")).toBe(used)
  })

  it("refuses uploads when the storage limit is missing or -1, never unlimited", async () => {
    const { org, upload } = await arrange()
    await db
      .update(organizationEntitlements)
      .set({
        resolved: sql`jsonb_set(resolved, '{limits}', (resolved->'limits') - 'limit.storage_bytes')`,
      })
      .where(eq(organizationEntitlements.orgId, org.id))
    expectFailure(await upload("a.pdf", PDF("a")), 403, "LIMIT_REACHED")
    await setLimits(org.id, { "limit.storage_bytes": -1 })
    expectFailure(await upload("a.pdf", PDF("a")), 403, "LIMIT_REACHED")
  })

  it("keeps reads open and refuses new uploads when the feature is off", async () => {
    const { owner, org, base, item, upload } = await arrange()
    const made = expectOk(await upload("keep.pdf", PDF("keep")), 201)
    await db
      .update(organizationEntitlements)
      .set({
        resolved: sql`jsonb_set(resolved, '{features}', coalesce(resolved->'features', '{}'::jsonb) || '{"feature.attachments": false}'::jsonb)`,
      })
      .where(eq(organizationEntitlements.orgId, org.id))
    expectFailure(
      await upload("new.pdf", PDF("new")),
      403,
      "ATTACHMENT_UPLOADS_UNAVAILABLE"
    )
    const list = expectOk(
      await owner.api.get<{ items: Dto[] }>(base, {
        query: { targetType: "item", targetId: item.id },
      })
    )
    expect(list.items.map((i) => i.id)).toEqual([made.id])
    expect((await owner.api.get(`${base}/${made.id}/download`)).status).toBe(
      200
    )
  })

  it("isolates organizations: B cannot list, download, delete or attach to A's records", async () => {
    const a = await arrange()
    const b = await arrange()
    const made = expectOk(await a.upload("secret.pdf", PDF("secret")), 201)

    // B uses A's ids under B's own organization path.
    expectFailure(
      await b.owner.api.get(`${b.base}/${made.id}/download`),
      404,
      "ATTACHMENT_NOT_FOUND"
    )
    expectFailure(await b.owner.api.delete(`${b.base}/${made.id}`), 404)
    expectFailure(
      await b.owner.api.get(b.base, {
        query: { targetType: "item", targetId: a.item.id },
      }),
      404
    )
    expectFailure(await b.upload("x.pdf", PDF("x"), a.item.id), 404)
    // B using A's organization path gets the same "not found" (no hint that the file exists).
    expectFailure(
      await b.owner.api.get(`${a.base}/${made.id}/download`),
      404,
      "ATTACHMENT_NOT_FOUND"
    )
    const [row] = await db
      .select({ status: attachments.status })
      .from(attachments)
      .where(and(eq(attachments.orgId, a.org.id), eq(attachments.id, made.id)))
    expect(row?.status).toBe("active")
  })
  it("downloads every active file as a ZIP organized by document, for administrators only", async () => {
    const a = await arrange()
    const b = await arrange()
    const keep = expectOk(await a.upload("scan.pdf", PDF("one")), 201)
    expectOk(await a.upload("scan.pdf", PDF("two")), 201)
    const gone = expectOk(await a.upload("removed.pdf", PDF("three")), 201)
    expectOk(await a.owner.api.delete(`${a.base}/${gone.id}`), 200)

    const manifest = expectOk(
      await a.owner.api.get<{
        totalFiles: number
        totalBytes: number
        parts: { part: number; files: number }[]
      }>(`${a.base}/archive`)
    )
    expect(manifest.totalFiles).toBe(2)
    expect(manifest.parts).toHaveLength(1)

    const zip = await a.owner.api.get(`${a.base}/archive/1`)
    expect(zip.status).toBe(200)
    expect(zip.headers.get("content-type")).toBe("application/zip")
    expect(zip.headers.get("content-disposition")).toContain("part-1-of-1")
    const text = JSON.stringify(zip.body)
    expect(text).toContain("Items/")
    expect(text).toContain("Widget")
    expect(text).toContain("scan.pdf")
    expect(text).toContain("scan (2).pdf")
    expect(text).not.toContain("removed.pdf")
    expect(text).toContain("index-part-1.csv")
    expect(keep.id).toBeTruthy()

    expectFailure(await a.owner.api.get(`${a.base}/archive/2`), 404)
    // Another organization's administrator gets nothing from this organization.
    expectFailure(
      await b.owner.api.get(`${a.base}/archive`),
      403,
      "ATTACHMENT_ARCHIVE_FORBIDDEN"
    )
    expectFailure(
      await b.owner.api.get(`${a.base}/archive/1`),
      403,
      "ATTACHMENT_ARCHIVE_FORBIDDEN"
    )
  })

  describe("retention", () => {
    const DAY = 86_400_000
    const run = () =>
      runAttachmentRetention(
        { db, store: createPostgresAttachmentStore(db) },
        new Date()
      )
    const exists = async (id: string) =>
      (
        await db
          .select({ id: attachments.id })
          .from(attachments)
          .where(eq(attachments.id, id))
      ).length > 0
    const chunks = async (id: string) =>
      (
        await db
          .select({ id: attachmentChunks.id })
          .from(attachmentChunks)
          .where(eq(attachmentChunks.attachmentId, id))
      ).length

    it("removes a deleted file only after 30 days, gives the bytes back, and keeps restored files", async () => {
      const { owner, org, base, upload } = await arrange()
      const gone = expectOk(await upload("gone.pdf", PDF("gone")), 201)
      const young = expectOk(await upload("young.pdf", PDF("young")), 201)
      const saved = expectOk(await upload("saved.pdf", PDF("saved")), 201)
      for (const f of [gone, young, saved])
        expectOk(await owner.api.delete(`${base}/${f.id}`), 200)
      const before = await readUsage(db, org.id, "limit.storage_bytes")
      expect(before).toBeGreaterThan(0)

      await db
        .update(attachments)
        .set({ deletedAt: new Date(Date.now() - 31 * DAY) })
        .where(eq(attachments.id, gone.id))
      await db
        .update(attachments)
        .set({ deletedAt: new Date(Date.now() - 29 * DAY) })
        .where(eq(attachments.id, young.id))
      expectOk(await owner.api.post(`${base}/${saved.id}/restore`), 200)

      const r = await run()
      expect(r.deletedFiles).toBeGreaterThanOrEqual(1)
      expect(await exists(gone.id)).toBe(false)
      expect(await chunks(gone.id)).toBe(0)
      expect(await exists(young.id)).toBe(true)
      expect(await chunks(young.id)).toBeGreaterThan(0)
      expect(await exists(saved.id)).toBe(true)
      expect(await readUsage(db, org.id, "limit.storage_bytes")).toBe(
        before - gone.sizeBytes
      )
    })

    it("removes every file of an organization 30 days after it closed, and not before", async () => {
      const { org, upload } = await arrange()
      const f = expectOk(await upload("keep.pdf", PDF("keep")), 201)

      // Open organization: nothing happens, however old the file is.
      await run()
      expect(await exists(f.id)).toBe(true)

      // Closed 10 days ago: still inside the window.
      await db
        .update(organizations)
        .set({ status: "closed", deletedAt: new Date(Date.now() - 10 * DAY) })
        .where(eq(organizations.id, org.id))
      await run()
      expect(await exists(f.id)).toBe(true)

      // Reopened: files stay.
      await db
        .update(organizations)
        .set({ status: "active", deletedAt: null })
        .where(eq(organizations.id, org.id))
      await run()
      expect(await exists(f.id)).toBe(true)

      // Closed 31 days ago: removed, and the counter goes back to zero.
      await db
        .update(organizations)
        .set({ status: "closed", deletedAt: new Date(Date.now() - 31 * DAY) })
        .where(eq(organizations.id, org.id))
      const r = await run()
      expect(r.closedOrgFiles).toBeGreaterThanOrEqual(1)
      expect(await exists(f.id)).toBe(false)
      expect(await chunks(f.id)).toBe(0)
      expect(await readUsage(db, org.id, "limit.storage_bytes")).toBe(0)
    })
  })
})
