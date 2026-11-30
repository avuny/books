import type { ActivityLogAction } from "../activity-log/index.js"

/**
 * Sync (offline-first) constants.
 *
 * Capture vs posting (agreed 2026-11-30): the phone CAPTURES sales as
 * pending drafts/captures and stock as append-only movements /
 * reservations. Posting to the ledger is server-only, on replay.
 * Phase 1 captures + re-validates; promotion of a capture to a posted
 * domain document is Phase 2 (it needs new offline-draft paths in the
 * sales-invoice / customer-payment services — the existing create paths
 * reject DRAFT orders and unposted invoices, see sync SPEC).
 */

export const SYNC_SCHEMA_VERSION = 1

/** Entities the sync surface knows about. */
export const SYNC_ENTITIES = [
  "item",
  "party",
  "sales_order",
  "sales_invoice",
  "customer_payment",
  "stock_movement",
] as const
export type SyncEntity = (typeof SYNC_ENTITIES)[number]

/**
 * Entities a phone may WRITE through POST /sync/mutations.
 * Reference data (item, party) is server-owned and read-only offline:
 * the phone pulls it, never pushes it. A mutation for a reference
 * entity is rejected with SYNC_ENTITY_NOT_WRITABLE (failed, visible
 * reason — never silently dropped).
 */
export const SYNC_WRITABLE_ENTITIES = [
  "sales_order",
  "sales_invoice",
  "customer_payment",
  "stock_movement",
] as const
export type SyncWritableEntity = (typeof SYNC_WRITABLE_ENTITIES)[number]

export const SYNC_MUTATION_OPS = ["create", "update", "delete"] as const
export type SyncMutationOp = (typeof SYNC_MUTATION_OPS)[number]

export const SYNC_MUTATION_STATUSES = [
  "applied",
  "duplicate",
  "conflict",
  "failed",
] as const
export type SyncMutationStatus = (typeof SYNC_MUTATION_STATUSES)[number]

export const SYNC_CHANGE_OPS = ["upsert", "delete"] as const
export type SyncChangeOp = (typeof SYNC_CHANGE_OPS)[number]

/**
 * Server-side capture lifecycle (Phase 1). A capture is a durable
 * server record of what the phone captured offline. It is NOT a
 * posted document: no journal entry, no stock deduction, no payment
 * allocation. PROMOTED is written by the Phase 2 promotion step.
 */
export const SYNC_CAPTURE_STATUSES = [
  "CAPTURED",
  /** Phase 3: a promote holds the capture while its saga runs (see sync.promotion.ts). */
  "PROMOTING",
  "PROMOTED",
  "FAILED",
  "EXPIRED",
  "VOIDED",
] as const
export type SyncCaptureStatus = (typeof SYNC_CAPTURE_STATUSES)[number]

/** Idempotency keys and tombstones are retained 90 days (Stripe keeps >=24h — too short for offline-first). */
export const SYNC_IDEMPOTENCY_RETENTION_DAYS = 90
export const SYNC_TOMBSTONE_RETENTION_DAYS = 90

/** A pending offline payment is a promise, like Square: hard expiry 72h after capture. The seller bears expired/declined payments. */
export const SYNC_PENDING_PAYMENT_EXPIRY_HOURS = 72

/** POST /sync/mutations batch limits. */
export const SYNC_MAX_MUTATIONS_PER_BATCH = 100

/** GET /sync/pull paging. */
export const SYNC_PULL_DEFAULT_LIMIT = 500
export const SYNC_PULL_MAX_LIMIT = 500

/** GET /sync/bootstrap paging (same ceiling as pull: a snapshot is a pull from the beginning). */
export const SYNC_BOOTSTRAP_DEFAULT_LIMIT = 500
export const SYNC_BOOTSTRAP_MAX_LIMIT = 500

/**
 * Conflict resolutions (POST /sync/conflicts/:mutationId/resolve).
 * keepMine re-applies the phone's mutation at the server version;
 * keepTheirs accepts the server row; merge applies `patch` over the
 * phone's patch at the server version. Every resolution is itself an
 * idempotent mutation (new key, baseVersion = server version).
 */
export const SYNC_CONFLICT_RESOLUTIONS = [
  "keepMine",
  "keepTheirs",
  "merge",
] as const
export type SyncConflictResolution =
  (typeof SYNC_CONFLICT_RESOLUTIONS)[number]

/**
 * Attachments (POST /sync/attachments/presign). Photos / PDFs /
 * receipts only; the server verifies size / type / tenant on presign
 * and the upload goes direct to S3-compatible storage. 10 MiB cap:
 * larger than the 2 MiB avatar cap because receipts are PDFs, still
 * small enough to keep the outbox cheap. No other content types.
 */
export const SYNC_ATTACHMENT_MAX_BYTES = 10 * 1024 * 1024
export const SYNC_ATTACHMENT_ALLOWED_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "application/pdf",
] as const
export type SyncAttachmentAllowedType =
  (typeof SYNC_ATTACHMENT_ALLOWED_TYPES)[number]
/** Presigned PUT URLs live 15 minutes: long enough to upload on a flaky connection, short enough to limit replay. */
export const SYNC_ATTACHMENT_PRESIGN_TTL_SECONDS = 900

/** Phase 3: a promotion holds the capture for at most 15 minutes. A stale lease (crashed worker, dead phone) is reclaimable by POST /sync/captures/:captureId/recover. */
export const SYNC_PROMOTION_LEASE_SECONDS = 900

/** Attachment lifecycle (Phase 3 confirm). */
export const SYNC_ATTACHMENT_STATUSES = [
  "PRESIGNED",
  "CONFIRMED",
  "EXPIRED",
  "FAILED",
] as const
export type SyncAttachmentStatus =
  (typeof SYNC_ATTACHMENT_STATUSES)[number]

/** Daily reconciliation job key (seeded in migration 0063 into scheduled_jobs). */
export const SYNC_RECONCILIATION_JOB_KEY = "sync_reconciliation"

/** PowerSync Sync Stream names (see apps/server sync.powersync.ts). */
export const SYNC_POWERSYNC_STREAMS = [
  "sync_reference",
  "sync_sales_orders",
  "sync_documents",
  "sync_stock",
] as const
export type SyncPowerSyncStream = (typeof SYNC_POWERSYNC_STREAMS)[number]

export const SYNC_AUDIT_EVENTS = {
  MUTATION_APPLIED: "sync.mutation_applied",
  MUTATION_DUPLICATE: "sync.mutation_duplicate",
  MUTATION_CONFLICT: "sync.mutation_conflict",
  MUTATION_FAILED: "sync.mutation_failed",
  CAPTURE_EXPIRED: "sync.capture_expired",
  PULL: "sync.pull",
  /** Phase 2: a capture became a posted domain document. */
  CAPTURE_PROMOTED: "sync.capture_promoted",
  CAPTURE_PROMOTION_FAILED: "sync.capture_promotion_failed",
  CONFLICT_RESOLVED: "sync.conflict_resolved",
  ATTACHMENT_PRESIGNED: "sync.attachment_presigned",
  /** Phase 3: a presigned upload was verified and linked to its parent record. */
  ATTACHMENT_CONFIRMED: "sync.attachment_confirmed",
  /** Phase 3: a stale promotion lease was cleared so the capture can be retried. */
  CAPTURE_RECOVERED: "sync.capture_recovered",
  /** Phase 3: a reconciliation run finished (findings in sync_reconciliation_runs). */
  RECONCILIATION_RUN: "sync.reconciliation_run",
} as const satisfies Record<string, ActivityLogAction>
