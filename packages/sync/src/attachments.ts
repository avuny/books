import { asc, eq } from 'drizzle-orm';
import { getSyncApi } from './host.js';
import { SyncApiError } from './api.js';
import { getDb, getSyncTables, newId } from './host.js';
import type { attachmentUploads as AttachmentUploadsTable } from './schema.js';

import type {
  ConfirmAttachmentResponse,
  PresignAttachmentResponse,
} from './types.js';

/** The injected `attachment_uploads` table (host-supplied, see host.ts). */
function attachmentUploadsTable() {
  return getSyncTables().attachmentUploads;
}

/** One row of the injected `attachment_uploads` table. */
type AttachmentUploadRow = typeof AttachmentUploadsTable.$inferSelect;

/**
 * Attachment queue (Phase 3 — durable).
 *
 * Flow: persist a row → presign → PUT the raw bytes to the
 * presigned URL → confirm (server verifies the object with a
 * signed HEAD and links it to its parent record). The file never
 * passes through the API. The queue lives in SQLite
 * (`attachment_uploads`), not in memory: Phase 2's in-memory
 * queue lost entries on app kill, and an upload that never
 * started left nothing behind to retry. Now a kill mid-upload
 * leaves a row behind — `drainAttachmentQueue` resumes it.
 *
 * The file BYTES are not in SQLite: `localUri` points at the
 * file in the app document directory (attachments live outside
 * Caches/tmp, which the OS can purge). The caller supplies
 * `loadBytes` to turn a `localUri` back into bytes — if the file
 * is gone, the entry fails visibly as `file missing`, never
 * silently.
 *
 * Statuses: queued → uploading → uploaded (PUT done, confirm
 * pending) → confirmed (terminal) | failed | expired (the
 * 15-minute presigned URL lapsed before the PUT — re-presign).
 * An entry leaves the queue only on confirm, never on upload.
 */

/** Raw file bytes for a PUT upload (whatever the platform fetch accepts). */
export type UploadBytes = Uint8Array | Blob | string | ArrayBuffer;

/** Turn a stored `localUri` back into uploadable bytes. */
export type LoadAttachmentBytes = (localUri: string) => Promise<UploadBytes>;

export type AttachmentUploadStatus =
  | 'queued'
  | 'uploading'
  | 'uploaded'
  | 'confirmed'
  | 'failed'
  | 'expired';

export interface QueuedAttachment {
  /** Local id (UUIDv7) for the queue entry. */
  id: string;
  /** Object key in storage (tenant-scoped, server-chosen). Empty until presigned. */
  key: string;
  /** Server sync_attachments row id, set at presign. */
  attachmentId?: string;
  fileName: string;
  contentType: string;
  sizeBytes: number;
  /** Durable path of the file in the app document directory. */
  localUri: string;
  parentEntity?: string;
  parentEntityId?: string;
  status: AttachmentUploadStatus;
  attempts: number;
  error?: string;
}

function toQueued(row: AttachmentUploadRow): QueuedAttachment {
  return {
    attachmentId: row.attachmentId ?? undefined,
    attempts: row.attempts,
    contentType: row.contentType,
    error: row.error ?? undefined,
    fileName: row.fileName,
    id: row.id,
    key: row.key,
    localUri: row.localUri,
    parentEntity: row.parentEntity ?? undefined,
    parentEntityId: row.parentEntityId ?? undefined,
    sizeBytes: row.sizeBytes,
    status: row.status as AttachmentUploadStatus,
  };
}

export async function listQueuedAttachments(
  tenantId?: string,
): Promise<QueuedAttachment[]> {
  const db = getDb();
  const rows = tenantId
    ? await db
        .select()
        .from(attachmentUploadsTable())
        .where(eq(attachmentUploadsTable().tenantId, tenantId))
        .orderBy(asc(attachmentUploadsTable().createdAt))
    : await db
        .select()
        .from(attachmentUploadsTable())
        .orderBy(asc(attachmentUploadsTable().createdAt));
  return rows.map(toQueued);
}

async function setStatus(
  id: string,
  status: AttachmentUploadStatus,
  patch: Partial<{
    key: string;
    attachmentId: string;
    error: string | null;
    attempts: number;
  }> = {},
): Promise<void> {
  // Only defined keys reach `.set()` — Drizzle must not receive
  // `undefined` values.
  await getDb()
    .update(attachmentUploadsTable())
    .set({
      status,
      updatedAt: new Date().toISOString(),
      ...(patch.key !== undefined ? { key: patch.key } : {}),
      ...(patch.attachmentId !== undefined ? { attachmentId: patch.attachmentId } : {}),
      ...(patch.error !== undefined ? { error: patch.error } : {}),
      ...(patch.attempts !== undefined ? { attempts: patch.attempts } : {}),
    })
    .where(eq(attachmentUploadsTable().id, id));
}

/**
 * Presign + upload + confirm one file. `bytes` is the raw file
 * content (Blob / Uint8Array / ArrayBuffer — whatever fetch
 * accepts). The row is persisted BEFORE the first network call,
 * so a kill at any point leaves a retryable entry behind.
 * `parentEntity` / `parentEntityId` are required for confirm —
 * without a parent the upload can never be linked, so it is
 * refused up front instead of orphaning the object in storage.
 * Returns the queue entry: `confirmed` on success, `failed` (with
 * the server reason) or `expired` otherwise. A 503 means storage
 * is not configured on the server.
 */
export async function uploadAttachment(
  orgId: string,
  input: {
    id?: string;
    localUri: string;
    fileName: string;
    contentType: string;
    sizeBytes: number;
    bytes: UploadBytes;
    parentEntity: string;
    parentEntityId: string;
  },
): Promise<QueuedAttachment> {
  const id = input.id ?? newId();
  const nowIso = new Date().toISOString();
  const db = getDb();
  await db
    .insert(attachmentUploadsTable())
    .values({
      attachmentId: null,
      attempts: 0,
      contentType: input.contentType,
      createdAt: nowIso,
      error: null,
      fileName: input.fileName,
      id,
      key: '',
      localUri: input.localUri,
      parentEntity: input.parentEntity,
      parentEntityId: input.parentEntityId,
      sizeBytes: input.sizeBytes,
      status: 'queued',
      tenantId: orgId,
      updatedAt: nowIso,
    })
    .onConflictDoNothing();
  return runUpload(orgId, id, input.bytes);
}

async function runUpload(
  orgId: string,
  id: string,
  bytes: UploadBytes,
): Promise<QueuedAttachment> {
  const [row] = await getDb()
    .select()
    .from(attachmentUploadsTable())
    .where(eq(attachmentUploadsTable().id, id))
    .limit(1);
  if (!row) throw new Error(`ATTACHMENT_NOT_QUEUED: ${id}`);
  const entry = toQueued(row);
  try {
    await setStatus(id, 'uploading', { attempts: entry.attempts + 1 });
    const presigned = (await getSyncApi().presignAttachment(orgId, {
      contentType: entry.contentType,
      entity: entry.parentEntity,
      entityId: entry.parentEntityId,
      fileName: entry.fileName,
      sizeBytes: entry.sizeBytes,
    })) as unknown as PresignAttachmentResponse;
    await setStatus(id, 'uploading', {
      attachmentId: presigned.attachmentId,
      key: presigned.key,
    });
    // TS 6: a bare Uint8Array<ArrayBufferLike> is not a BodyInit (its buffer
    // may be a SharedArrayBuffer). Copy to an exact ArrayBuffer — same bytes
    // on the wire. Blob / string / ArrayBuffer pass through unchanged.
    const body =
      bytes instanceof Uint8Array ? new Uint8Array(bytes).buffer : bytes;
    const res = await fetch(presigned.uploadUrl, {
      body,
      headers: { 'Content-Type': entry.contentType },
      method: 'PUT',
    });
    if (!res.ok) throw new Error(`UPLOAD_FAILED: storage answered ${res.status}`);
    await setStatus(id, 'uploaded');
    return confirmQueued(orgId, { ...entry, key: presigned.key });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'upload failed';
    // 503: storage not configured — keep the row queued, not failed,
    // so the next drain retries it once the server is configured.
    if (err instanceof SyncApiError && err.status === 503) {
      await setStatus(id, 'queued', { error: message });
    } else {
      await setStatus(id, 'failed', { error: message });
    }
    const [failed] = await getDb()
      .select()
      .from(attachmentUploadsTable())
      .where(eq(attachmentUploadsTable().id, id))
      .limit(1);
    return toQueued(failed!);
  }
}

/**
 * Confirm one uploaded entry (PUT already done). Verifies the
 * object in storage and links it to its parent. Idempotent: a
 * replay for an already-CONFIRMED attachment returns it unchanged.
 * Mismatch / expiry / missing object fail the entry visibly with
 * the server reason — the object stays in storage unreferenced
 * and is surfaced by GET /sync/health.
 */
export async function confirmQueued(
  orgId: string,
  entry: QueuedAttachment,
): Promise<QueuedAttachment> {
  if (!entry.key) throw new Error('ATTACHMENT_NO_KEY: presign first');
  if (!entry.parentEntity || !entry.parentEntityId) {
    throw new Error('ATTACHMENT_NO_PARENT: confirm needs parentEntity + parentEntityId');
  }
  try {
    const response = (await getSyncApi().confirmAttachment(orgId, entry.key, {
      contentType: entry.contentType,
      parentEntity: entry.parentEntity,
      parentEntityId: entry.parentEntityId,
      sizeBytes: entry.sizeBytes,
    })) as unknown as ConfirmAttachmentResponse;
    if (response.attachment.status === 'CONFIRMED') {
      await setStatus(entry.id, 'confirmed', { error: null });
    } else {
      await setStatus(entry.id, 'failed', {
        error: `confirm returned ${response.attachment.status}`,
      });
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : 'confirm failed';
    await setStatus(entry.id, 'failed', { error: message });
  }
  const [row] = await getDb()
    .select()
    .from(attachmentUploadsTable())
    .where(eq(attachmentUploadsTable().id, entry.id))
    .limit(1);
  return toQueued(row!);
}

/**
 * Resume every entry that is not confirmed: re-presign expired
 * ones (the old URL lapsed after 15 minutes), re-PUT queued /
 * failed ones from `loadBytes`, confirm uploaded ones. Entries
 * whose file is gone at `localUri` fail visibly as file missing.
 * Returns the entries as they stand after the drain.
 */
export async function drainAttachmentQueue(
  orgId: string,
  loadBytes: LoadAttachmentBytes,
): Promise<QueuedAttachment[]> {
  const pending = (await listQueuedAttachments(orgId)).filter(
    (e) => e.status !== 'confirmed',
  );
  const results: QueuedAttachment[] = [];
  for (const entry of pending) {
    if (entry.status === 'uploaded') {
      results.push(await confirmQueued(orgId, entry));
      continue;
    }
    let bytes: UploadBytes;
    try {
      bytes = await loadBytes(entry.localUri);
    } catch {
      await setStatus(entry.id, 'failed', {
        error: 'file missing — the local file at localUri is gone',
      });
      const [gone] = await getDb()
        .select()
        .from(attachmentUploadsTable())
        .where(eq(attachmentUploadsTable().id, entry.id))
        .limit(1);
      results.push(toQueued(gone!));
      continue;
    }
    // Re-run from presign: the old URL expired after 15 minutes
    // (status expired) or the PUT never completed (queued/failed).
    results.push(await runUpload(orgId, entry.id, bytes));
  }
  return results;
}

/** Retry one entry (presigns again — the old URL expired after 15 minutes). */
export async function retryAttachment(
  orgId: string,
  entryId: string,
  loadBytes: LoadAttachmentBytes,
): Promise<QueuedAttachment> {
  const [row] = await getDb()
    .select()
    .from(attachmentUploadsTable())
    .where(eq(attachmentUploadsTable().id, entryId))
    .limit(1);
  if (!row) throw new Error(`ATTACHMENT_NOT_QUEUED: ${entryId}`);
  const entry = toQueued(row);
  if (entry.status === 'confirmed') return entry;
  if (entry.status === 'uploaded') return confirmQueued(orgId, entry);
  const bytes = await loadBytes(entry.localUri);
  return runUpload(orgId, entry.id, bytes);
}
