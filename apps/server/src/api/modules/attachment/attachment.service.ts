import { createHash, randomUUID } from "node:crypto"

import {
  ATTACHMENT_FEATURE_KEY,
  ATTACHMENT_FILE_NAME_MAX_LENGTH,
  ATTACHMENT_MAX_BYTES_KEY,
  ATTACHMENT_STORAGE_KEY,
  AttachmentErrorCode as Code,
  ATTACHMENT_TARGET_TYPES,
  type AttachmentDto,
  type AttachmentTargetType,
} from "@avuny/contracts/attachment"
import type { PermissionKey } from "@avuny/contracts"
import { attachments, and, desc, eq, type DB } from "@avuny/db"
import {
  consumeUsage,
  getEntitlementSnapshot,
  isFeatureEffective,
  limitFromSnapshot,
  releaseUsage,
} from "@avuny/entitlements"

import { detectAttachmentType } from "./attachment-type.js"
import type { AttachmentStore } from "./attachment-store.js"
import { ATTACHMENT_TARGETS } from "./attachment.targets.js"

/**
 * Attachment service (attachments SPEC sections 3 to 7). Every query names the organization first.
 * Reading needs `read` on the target, adding, deleting and restoring need `update` on it. Uploads
 * check the feature, the target, the per-file cap and the storage limit before a byte is stored.
 * Reads and downloads never depend on the feature or the plan, so downgrading hides nothing.
 */
export interface AttachmentDeps {
  db: DB
  store: AttachmentStore
  can(userId: string, key: PermissionKey, orgId: string): Promise<boolean>
}

export type Failure = {
  ok: false
  status: 400 | 403 | 404 | 413 | 415 | 422
  code: string
  message: string
  limit?: number
  used?: number
}
type Result<T> = { ok: true; data: T } | Failure

const fail = (
  status: Failure["status"],
  code: string,
  message: string,
  extra: Partial<Failure> = {}
): Failure => ({ ok: false, status, code, message, ...extra })

const TYPE_SET = new Set<string>(ATTACHMENT_TARGET_TYPES)

/** Display name only: control characters out, length capped, no path parts. */
export function safeFileName(raw: string, extension: string): string {
  const cleaned = [...raw]
    .filter((ch) => ch.charCodeAt(0) >= 32 && ch.charCodeAt(0) !== 127)
    .join("")
    .replace(/[\\/]/g, "_")
    .trim()
  const base = cleaned.replace(/\.[A-Za-z0-9]{1,5}$/, "") || "file"
  const room = ATTACHMENT_FILE_NAME_MAX_LENGTH - extension.length - 1
  return `${base.slice(0, Math.max(1, room))}.${extension}`
}

type Row = typeof attachments.$inferSelect
const toDto = (r: Row): AttachmentDto => ({
  id: r.id,
  targetType: r.targetType as AttachmentTargetType,
  targetId: r.targetId,
  fileName: r.fileName,
  contentType: r.contentType,
  sizeBytes: r.sizeBytes,
  uploadedBy: r.uploadedBy,
  uploadedAt: r.uploadedAt.toISOString(),
})

async function resolveTarget(
  deps: AttachmentDeps,
  input: {
    orgId: string
    userId: string
    targetType: string
    targetId: string
  },
  need: "read" | "write"
): Promise<Result<AttachmentTargetType>> {
  const target = TYPE_SET.has(input.targetType)
    ? ATTACHMENT_TARGETS[input.targetType as AttachmentTargetType]
    : undefined
  if (!target)
    return fail(
      422,
      Code.ATTACHMENT_TARGET_INVALID,
      "This item cannot have files attached."
    )
  // Missing and not allowed look the same, so ids cannot be probed.
  const allowed = await deps.can(input.userId, target[need], input.orgId)
  const exists =
    allowed && (await target.exists(deps.db, input.orgId, input.targetId))
  if (!allowed || !exists)
    return fail(404, Code.ATTACHMENT_NOT_FOUND, "Not found.")
  return { ok: true, data: input.targetType as AttachmentTargetType }
}

export async function listAttachments(
  deps: AttachmentDeps,
  input: { orgId: string; userId: string; targetType: string; targetId: string }
): Promise<Result<AttachmentDto[]>> {
  const t = await resolveTarget(deps, input, "read")
  if (!t.ok) return t
  const rows = await deps.db
    .select()
    .from(attachments)
    .where(
      and(
        eq(attachments.orgId, input.orgId),
        eq(attachments.targetType, input.targetType),
        eq(attachments.targetId, input.targetId),
        eq(attachments.status, "active")
      )
    )
    .orderBy(desc(attachments.uploadedAt))
  return { ok: true, data: rows.map(toDto) }
}

export async function uploadAttachment(
  deps: AttachmentDeps,
  input: {
    orgId: string
    userId: string
    targetType: string
    targetId: string
    fileName: string
    bytes: Uint8Array
  }
): Promise<Result<AttachmentDto>> {
  const t = await resolveTarget(deps, input, "write")
  if (!t.ok) return t

  const snapshot = await getEntitlementSnapshot(deps.db, input.orgId)
  const feature = isFeatureEffective(snapshot, ATTACHMENT_FEATURE_KEY)
  if (!feature.effective)
    return fail(
      403,
      Code.ATTACHMENT_UPLOADS_UNAVAILABLE,
      "Uploading files is not available for this organization right now."
    )

  if (input.bytes.length === 0)
    return fail(400, Code.ATTACHMENT_EMPTY, "The file is empty.")
  const maxBytes = limitFromSnapshot(snapshot, ATTACHMENT_MAX_BYTES_KEY)
  if (maxBytes !== null && input.bytes.length > maxBytes)
    return fail(
      413,
      Code.ATTACHMENT_TOO_LARGE,
      "The file is larger than your plan allows.",
      {
        limit: maxBytes,
      }
    )
  const detected = detectAttachmentType(input.bytes, input.fileName)
  if (!detected)
    return fail(
      415,
      Code.ATTACHMENT_TYPE_NOT_ALLOWED,
      "This type of file is not allowed."
    )

  // Storage limit first (one atomic statement), then the row and the bytes. Any failure after the
  // counter moved gives the bytes back.
  const size = input.bytes.length
  const storageLimit = limitFromSnapshot(snapshot, ATTACHMENT_STORAGE_KEY)
  const used = await consumeUsage(deps.db, {
    orgId: input.orgId,
    key: ATTACHMENT_STORAGE_KEY,
    amount: size,
    limit: storageLimit,
  })
  if (!used.ok)
    return {
      ok: false,
      status: 403,
      code: "LIMIT_REACHED",
      message: "Your storage limit has been reached.",
      limit: used.limit,
      used: used.used,
    }

  const id = randomUUID()
  try {
    const [row] = await deps.db
      .insert(attachments)
      .values({
        id,
        orgId: input.orgId,
        targetType: input.targetType,
        targetId: input.targetId,
        fileName: safeFileName(input.fileName, detected.extension),
        contentType: detected.contentType,
        sizeBytes: size,
        sha256: createHash("sha256").update(input.bytes).digest("hex"),
        uploadedBy: input.userId,
      })
      .returning()
    try {
      await deps.store.put(input.orgId, id, input.bytes)
    } catch (e) {
      await deps.db
        .delete(attachments)
        .where(and(eq(attachments.orgId, input.orgId), eq(attachments.id, id)))
      throw e
    }
    return { ok: true, data: toDto(row!) }
  } catch (e) {
    await releaseUsage(deps.db, {
      orgId: input.orgId,
      key: ATTACHMENT_STORAGE_KEY,
      amount: size,
    })
    throw e
  }
}

export async function downloadAttachment(
  deps: AttachmentDeps,
  input: { orgId: string; userId: string; id: string }
): Promise<Result<{ dto: AttachmentDto; bytes: Uint8Array }>> {
  const [row] = await deps.db
    .select()
    .from(attachments)
    .where(
      and(
        eq(attachments.orgId, input.orgId),
        eq(attachments.id, input.id),
        eq(attachments.status, "active")
      )
    )
  if (!row) return fail(404, Code.ATTACHMENT_NOT_FOUND, "Not found.")
  const t = await resolveTarget(
    deps,
    { ...input, targetType: row.targetType, targetId: row.targetId },
    "read"
  )
  if (!t.ok) return t
  const bytes = await deps.store.get(input.orgId, input.id)
  if (!bytes) return fail(404, Code.ATTACHMENT_NOT_FOUND, "Not found.")
  return { ok: true, data: { dto: toDto(row), bytes } }
}

/**
 * Soft delete (A5): the row is hidden and the bytes stay for 30 days. Storage usage is released
 * only when the bytes are really removed by the retention sweep (a later phase), so a deleted file
 * still counts until then.
 */
export async function deleteAttachment(
  deps: AttachmentDeps,
  input: { orgId: string; userId: string; id: string },
  to: "deleted" | "active" = "deleted"
): Promise<Result<AttachmentDto>> {
  const from = to === "deleted" ? "active" : "deleted"
  const [row] = await deps.db
    .select()
    .from(attachments)
    .where(
      and(
        eq(attachments.orgId, input.orgId),
        eq(attachments.id, input.id),
        eq(attachments.status, from)
      )
    )
  if (!row) return fail(404, Code.ATTACHMENT_NOT_FOUND, "Not found.")
  const t = await resolveTarget(
    deps,
    { ...input, targetType: row.targetType, targetId: row.targetId },
    "write"
  )
  if (!t.ok) return t
  const [updated] = await deps.db
    .update(attachments)
    .set(
      to === "deleted"
        ? { status: "deleted", deletedBy: input.userId, deletedAt: new Date() }
        : { status: "active", deletedBy: null, deletedAt: null }
    )
    .where(
      and(eq(attachments.orgId, input.orgId), eq(attachments.id, input.id))
    )
    .returning()
  return { ok: true, data: toDto(updated!) }
}
