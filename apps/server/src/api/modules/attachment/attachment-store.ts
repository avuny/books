/**
 * AttachmentStore: where the bytes of uploaded files live (attachments SPEC, owner decision D-19).
 * The Postgres store below is the provider today. A later move to object storage is a new class
 * behind this interface plus configuration, and a one-time copy; nothing else changes.
 * Files are private: they are read only through the API after a permission check.
 */
import { and, asc, eq, inArray } from "drizzle-orm"
import { attachmentChunks, type DB, type Tx } from "@avuny/db"

export interface AttachmentStore {
  /** Stores the bytes of one attachment. Putting an id that already exists replaces it. */
  put(orgId: string, attachmentId: string, bytes: Uint8Array): Promise<void>
  /** The bytes, or null when the attachment has none. */
  get(orgId: string, attachmentId: string): Promise<Uint8Array | null>
  /** Removes the bytes. Succeeds when they are already gone. */
  delete(orgId: string, attachmentId: string): Promise<void>
  /** Removes the bytes of many attachments of one organization. Succeeds for ids already gone. */
  deleteMany(orgId: string, attachmentIds: readonly string[]): Promise<void>
}

export const ATTACHMENT_CHUNK_BYTES = 256 * 1024

const SAFE_ID = /^[A-Za-z0-9_-]{1,64}$/
function checkIds(orgId: string, attachmentId: string): void {
  if (!SAFE_ID.test(orgId) || !SAFE_ID.test(attachmentId))
    throw new Error("Unsafe id for an attachment store key")
}

/** In-memory store for tests. Keys are org first, like a bucket prefix. */
export function createMemoryAttachmentStore(): AttachmentStore & {
  size(): number
} {
  const m = new Map<string, Uint8Array>()
  const key = (orgId: string, id: string) => `attachments/${orgId}/${id}`
  return {
    async put(orgId, id, bytes) {
      checkIds(orgId, id)
      m.set(key(orgId, id), new Uint8Array(bytes))
    },
    async get(orgId, id) {
      checkIds(orgId, id)
      const v = m.get(key(orgId, id))
      return v ? new Uint8Array(v) : null
    },
    async delete(orgId, id) {
      checkIds(orgId, id)
      m.delete(key(orgId, id))
    },
    async deleteMany(orgId, ids) {
      for (const id of ids) {
        checkIds(orgId, id)
        m.delete(key(orgId, id))
      }
    },
    size: () => m.size,
  }
}

/**
 * Postgres store: the bytes go into `attachment_chunks` in pieces of at most 256 KB. Every query
 * names the organization, so one organization can never read another's chunks. The caller owns
 * the `attachments` row (the chunks reference it), so the row is created first.
 */
export function createPostgresAttachmentStore(db: DB): AttachmentStore {
  return {
    async put(orgId, id, bytes) {
      checkIds(orgId, id)
      await db.transaction(async (tx: Tx) => {
        await tx
          .delete(attachmentChunks)
          .where(
            and(
              eq(attachmentChunks.orgId, orgId),
              eq(attachmentChunks.attachmentId, id)
            )
          )
        for (
          let at = 0, no = 0;
          at < bytes.length;
          at += ATTACHMENT_CHUNK_BYTES, no++
        ) {
          const part = bytes.subarray(at, at + ATTACHMENT_CHUNK_BYTES)
          await tx.insert(attachmentChunks).values({
            orgId,
            attachmentId: id,
            chunkNo: no,
            bytes: Buffer.from(part),
            byteLength: part.length,
          })
        }
      })
    },
    async get(orgId, id) {
      checkIds(orgId, id)
      const rows = await db
        .select({ bytes: attachmentChunks.bytes })
        .from(attachmentChunks)
        .where(
          and(
            eq(attachmentChunks.orgId, orgId),
            eq(attachmentChunks.attachmentId, id)
          )
        )
        .orderBy(asc(attachmentChunks.chunkNo))
      if (rows.length === 0) return null
      return new Uint8Array(Buffer.concat(rows.map((r) => r.bytes)))
    },
    async delete(orgId, id) {
      checkIds(orgId, id)
      await db
        .delete(attachmentChunks)
        .where(
          and(
            eq(attachmentChunks.orgId, orgId),
            eq(attachmentChunks.attachmentId, id)
          )
        )
    },
    async deleteMany(orgId, ids) {
      checkIds(orgId, "x")
      for (const id of ids) checkIds(orgId, id)
      if (ids.length === 0) return
      await db
        .delete(attachmentChunks)
        .where(
          and(
            eq(attachmentChunks.orgId, orgId),
            inArray(attachmentChunks.attachmentId, [...ids])
          )
        )
    },
  }
}
