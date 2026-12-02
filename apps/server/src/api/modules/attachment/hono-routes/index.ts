import { createOpenAPIRouter } from "@avuny/hono"
import { ATTACHMENT_ALLOWED_TYPES } from "@avuny/contracts/attachment"

import { requireAuth } from "../../auth/index.js"
import { permissionChecker } from "../../role/deps.js"
import { db } from "../../../db.js"
import {
  buildArchivePart,
  getArchiveManifest,
  type ArchiveDeps,
} from "../attachment-archive.js"
import { createPostgresAttachmentStore } from "../attachment-store.js"
import {
  deleteAttachment,
  downloadAttachment,
  listAttachments,
  uploadAttachment,
  type AttachmentDeps,
  type Failure,
} from "../attachment.service.js"

/** Largest body read before any check, so an oversized upload is refused cheaply. */
const HARD_MAX_BYTES = 64 * 1024 * 1024
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export function createAttachmentRoutes(
  overrides: Partial<AttachmentDeps> = {}
) {
  const deps: AttachmentDeps = {
    db,
    store: createPostgresAttachmentStore(db),
    can: (userId, key, orgId) =>
      permissionChecker.check({ userId }, key, { orgId }),
    ...overrides,
  }
  const router = createOpenAPIRouter()
  const base = "/organizations/:orgId/attachments"
  router.use(base, requireAuth)
  router.use(`${base}/*`, requireAuth)

  const send = (c: any, f: Failure) =>
    c.json(
      {
        success: false as const,
        type: "domain",
        code: f.code,
        message: f.message,
        ...(f.limit !== undefined ? { limit: f.limit, used: f.used } : {}),
      },
      f.status
    )
  const notFound = (c: any) =>
    c.json(
      {
        success: false,
        type: "domain",
        code: "ATTACHMENT_NOT_FOUND",
        message: "Not found.",
      },
      404
    )

  // Download all files (administrators): the manifest lists parts, each part is a ZIP organized by document.
  const archiveDeps = deps as ArchiveDeps
  const archiveFail = (
    c: any,
    f: { status: 403 | 404; code: string; message: string }
  ) =>
    c.json(
      {
        success: false as const,
        type: "domain",
        code: f.code,
        message: f.message,
      },
      f.status
    )
  router.get(`${base}/archive`, async (c) => {
    const orgId = c.req.param("orgId")
    if (!UUID.test(orgId)) return notFound(c)
    const r = await getArchiveManifest(archiveDeps, {
      orgId,
      userId: c.get("user").id,
    })
    return r.ok
      ? c.json({ success: true as const, data: r.data }, 200)
      : archiveFail(c, r)
  })
  router.get(`${base}/archive/:part`, async (c) => {
    const orgId = c.req.param("orgId")
    const part = Number(c.req.param("part"))
    if (!UUID.test(orgId) || !Number.isInteger(part) || part < 1)
      return notFound(c)
    const r = await buildArchivePart(archiveDeps, {
      orgId,
      userId: c.get("user").id,
      part,
    })
    if (!r.ok) return archiveFail(c, r)
    return new Response(r.data.zip as unknown as BodyInit, {
      status: 200,
      headers: {
        "Content-Type": "application/zip",
        "Content-Length": String(r.data.zip.length),
        "Content-Disposition": `attachment; filename="${r.data.fileName}"`,
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "private, no-store",
      },
    })
  })

  // List: GET ?targetType=&targetId=
  router.get(base, async (c) => {
    const orgId = c.req.param("orgId")
    const targetType = c.req.query("targetType") ?? ""
    const targetId = c.req.query("targetId") ?? ""
    if (!UUID.test(orgId) || !UUID.test(targetId)) return notFound(c)
    const r = await listAttachments(deps, {
      orgId,
      userId: c.get("user").id,
      targetType,
      targetId,
    })
    return r.ok
      ? c.json({ success: true as const, data: { items: r.data } }, 200)
      : send(c, r)
  })

  // Upload: POST ?targetType=&targetId=&fileName= with the file bytes as the body.
  router.post(base, async (c) => {
    const orgId = c.req.param("orgId")
    const targetId = c.req.query("targetId") ?? ""
    if (!UUID.test(orgId) || !UUID.test(targetId)) return notFound(c)
    const declared = Number(c.req.header("content-length") ?? "0")
    if (declared > HARD_MAX_BYTES)
      return c.json(
        {
          success: false,
          type: "domain",
          code: "ATTACHMENT_TOO_LARGE",
          message: "The file is larger than allowed.",
        },
        413
      )
    const bytes = new Uint8Array(await c.req.arrayBuffer())
    const r = await uploadAttachment(deps, {
      orgId,
      userId: c.get("user").id,
      targetType: c.req.query("targetType") ?? "",
      targetId,
      fileName: c.req.query("fileName") ?? "file",
      bytes,
    })
    return r.ok
      ? c.json({ success: true as const, data: r.data }, 201)
      : send(c, r)
  })

  // Download: always as an attachment, never rendered in our origin.
  router.get(`${base}/:id/download`, async (c) => {
    const orgId = c.req.param("orgId")
    const id = c.req.param("id")
    if (!UUID.test(orgId) || !UUID.test(id)) return notFound(c)
    const r = await downloadAttachment(deps, {
      orgId,
      userId: c.get("user").id,
      id,
    })
    if (!r.ok) return send(c, r)
    const type = (ATTACHMENT_ALLOWED_TYPES as readonly string[]).includes(
      r.data.dto.contentType
    )
      ? r.data.dto.contentType
      : "application/octet-stream"
    return new Response(r.data.bytes as unknown as BodyInit, {
      status: 200,
      headers: {
        "Content-Type": type,
        "Content-Length": String(r.data.bytes.length),
        "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(r.data.dto.fileName)}`,
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "private, no-store",
      },
    })
  })

  router.delete(`${base}/:id`, async (c) => {
    const orgId = c.req.param("orgId")
    const id = c.req.param("id")
    if (!UUID.test(orgId) || !UUID.test(id)) return notFound(c)
    const r = await deleteAttachment(deps, {
      orgId,
      userId: c.get("user").id,
      id,
    })
    return r.ok
      ? c.json({ success: true as const, data: r.data }, 200)
      : send(c, r)
  })

  // Restore within the recovery window (a deleted row is kept 30 days).
  router.post(`${base}/:id/restore`, async (c) => {
    const orgId = c.req.param("orgId")
    const id = c.req.param("id")
    if (!UUID.test(orgId) || !UUID.test(id)) return notFound(c)
    const r = await deleteAttachment(
      deps,
      { orgId, userId: c.get("user").id, id },
      "active"
    )
    return r.ok
      ? c.json({ success: true as const, data: r.data }, 200)
      : send(c, r)
  })

  return router
}

export const attachmentRoutes = createAttachmentRoutes()
export default attachmentRoutes
