import { z } from "@avuny/zod"
import { CustomerPaymentMethodSchema } from "../customer-payment/schemas.js"
import {
  CreateSalesOrderSchema,
  UpdateSalesOrderSchema,
} from "../sales-order/schemas.js"
import { STOCK_MOVEMENT_TYPES } from "../stock-movement/constants.js"
import {
  SYNC_ATTACHMENT_ALLOWED_TYPES,
  SYNC_ATTACHMENT_MAX_BYTES,
  SYNC_BOOTSTRAP_MAX_LIMIT,
  SYNC_CAPTURE_STATUSES,
  SYNC_CHANGE_OPS,
  SYNC_CONFLICT_RESOLUTIONS,
  SYNC_ENTITIES,
  SYNC_MUTATION_OPS,
  SYNC_MUTATION_STATUSES,
  SYNC_PULL_MAX_LIMIT,
  SYNC_SCHEMA_VERSION,
} from "./constants.js"

const id = z.string().uuid()
const datetime = z.string().datetime()
const date = z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD")
const quantity = z
  .string()
  .trim()
  .regex(/^\d{1,12}(\.\d{1,6})?$/, "Invalid quantity")
/** Integer minor units as a string ("12500" = 125.00 in a two-decimal currency). */
const minorAmount = z.string().trim().regex(/^\d{1,15}$/, "Invalid amount")
const rateBps = z.number().int().min(0).max(10_000)

/* ---------- mutation envelope ---------- */

export const SyncEntitySchema = z.enum(SYNC_ENTITIES)
export const SyncMutationOpSchema = z.enum(SYNC_MUTATION_OPS)

/**
 * One outbox entry. `id` is a client-generated UUIDv7 and IS the
 * idempotency key: the phone sends the same id (and the same
 * `Idempotency-Key` header) on every retry. Never reuse an id for a
 * different operation. `baseVersion` is the server version the phone
 * last saw for this entity (change_log version); omit it (or 0) for
 * creates. Client totals/prices/tax are NEVER trusted — the server
 * recomputes them from master data / the price snapshot stored at
 * capture time.
 */
export const SyncMutationSchema = z.object({
  id,
  entity: SyncEntitySchema,
  entityId: id,
  op: SyncMutationOpSchema,
  patch: z.record(z.string(), z.unknown()),
  baseVersion: z.number().int().min(0).optional(),
  schemaVersion: z.number().int().min(1),
  deviceId: id.optional(),
  clientTimestamp: datetime.optional(),
})
export type SyncMutation = z.infer<typeof SyncMutationSchema>

export const PostMutationsRequestSchema = z.object({
  mutations: z.array(SyncMutationSchema).min(1).max(100),
})
export type PostMutationsRequest = z.infer<typeof PostMutationsRequestSchema>

/**
 * Per-entry result. A batch always returns 200 with one result per
 * entry (auth/tenant failures aside): a conflict or a failed
 * re-validation is a per-entry outcome, not a batch error, so one bad
 * entry never blocks the rest of the outbox. `serverEntity` carries
 * the server id for the record (for creates the server id differs
 * from the client UUIDv7 — the phone must remap it) and, for
 * captures, its capture status. `reasonCode` is a SyncErrorCode (or a
 * domain error code when a delegated service rejected the apply);
 * `reason` is the human-readable message in the request locale.
 */
export const MutationResultSchema = z.object({
  id,
  status: z.enum(SYNC_MUTATION_STATUSES),
  serverVersion: z.number().int().min(0).optional(),
  serverEntity: z
    .object({
      entity: SyncEntitySchema,
      /** Server id (domain row id, or sync_captures id for a capture). */
      id,
      /** Client entity id this result answers, for remapping. */
      clientEntityId: id.optional(),
      status: z.string().optional(),
      number: z.string().optional(),
    })
    .optional(),
  reason: z.string().optional(),
  reasonCode: z.string().optional(),
})
export type MutationResult = z.infer<typeof MutationResultSchema>

export const PostMutationsResponseSchema = z.object({
  results: z.array(MutationResultSchema),
})
export type PostMutationsResponse = z.infer<typeof PostMutationsResponseSchema>

/* ---------- capture patches (what the phone sends in `patch`) ---------- */

/**
 * Sales-order draft patch. Reuses the sales-order create/update
 * contracts verbatim — the sync service delegates to the sales-order
 * service, which re-validates (customer, lines, prices, tax) and
 * recomputes totals server-side. The phone's totals are ignored.
 */
export const SalesOrderSyncCreatePatchSchema = CreateSalesOrderSchema
export type SalesOrderSyncCreatePatch = z.infer<
  typeof SalesOrderSyncCreatePatchSchema
>
export const SalesOrderSyncUpdatePatchSchema = UpdateSalesOrderSchema
export type SalesOrderSyncUpdatePatch = z.infer<
  typeof SalesOrderSyncUpdatePatchSchema
>

/**
 * Offline sales-invoice DRAFT capture. There is deliberately NO
 * delivery-line reference: an offline POS sale has no posted
 * delivery, and the existing sales-invoice create path rejects DRAFT
 * orders and requires POSTED delivery lines. Phase 1 stores the
 * capture (price snapshot included) in sync_captures; Phase 2
 * promotes it through a new offline-draft path that re-validates /
 * re-prices at replay. `unitPrice` here is the price SNAPSHOT at
 * capture time — the server never silently re-prices; a mismatch at
 * promotion is a visible failure.
 */
export const SalesInvoiceCaptureLineSchema = z.object({
  itemId: id,
  warehouseId: id.optional(),
  locationId: id.optional(),
  unitId: id,
  quantity,
  unitPrice: minorAmount,
  discountAmount: minorAmount.optional(),
  discountRateBps: rateBps.optional(),
  taxRateBps: rateBps.optional(),
  description: z.string().trim().max(500).optional(),
})
export type SalesInvoiceCaptureLine = z.infer<
  typeof SalesInvoiceCaptureLineSchema
>

export const SalesInvoiceCapturePatchSchema = z.object({
  /** Client UUIDv7 of the offline sales order this invoice belongs to (may itself still be unsynced). */
  salesOrderId: id,
  partyId: id,
  invoiceDate: date,
  dueDate: date.optional(),
  paymentTermId: id.optional(),
  currency: z.string().regex(/^[A-Z]{3}$/).optional(),
  notes: z.string().trim().max(1000).optional(),
  lines: z.array(SalesInvoiceCaptureLineSchema).min(1).max(500),
  /** When the sale was captured on the phone (for the 72h payment-expiry clock and audit). */
  capturedAt: datetime.optional(),
})
export type SalesInvoiceCapturePatch = z.infer<
  typeof SalesInvoiceCapturePatchSchema
>

/**
 * Offline customer-payment CAPTURE. This is a promise, never "Paid":
 * it can only allocate once its invoice is POSTED, so Phase 1 stores
 * it as a capture with `expiresAt` = capturedAt + 72h. A capture that
 * replays after expiry is marked failed with SYNC_PAYMENT_EXPIRED.
 * `salesInvoiceId` is the CLIENT uuid of the (possibly still
 * unsynced) invoice; the server resolves it to the server invoice id
 * at promotion time.
 */
export const CustomerPaymentCapturePatchSchema = z.object({
  partyId: id,
  salesInvoiceId: id.optional(),
  paymentDate: date,
  method: CustomerPaymentMethodSchema,
  /** Minor units, as captured. The server recomputes the amount from the invoice total at promotion; a mismatch fails visibly. */
  amountMinor: minorAmount,
  referenceNumber: z.string().trim().max(100).optional(),
  notes: z.string().trim().max(1000).optional(),
  capturedAt: datetime.optional(),
})
export type CustomerPaymentCapturePatch = z.infer<
  typeof CustomerPaymentCapturePatchSchema
>

/**
 * Append-only stock movement capture. Quantities are signed deltas in
 * the item's base unit, never "new stock = N". A `sale` capture is a
 * local reservation against the offline available stock; the final
 * stock deduction happens server-side at promotion (Phase 2).
 */
export const StockMovementCaptureLineSchema = z.object({
  itemId: id,
  batchId: id.optional(),
  warehouseId: id,
  /**
   * Legacy single location (one-side types: sale, purchase, opening,
   * sale_return, purchase_return, assembly_*). Phase 3: transfer
   * lines carry BOTH sides here instead; adjustment lines carry the
   * one real side plus the patch-level `direction`.
   */
  locationId: id.optional(),
  /** Transfer only: the location stock leaves. */
  fromLocationId: id.optional(),
  /** Transfer only: the location stock enters. */
  toLocationId: id.optional(),
  /** Positive decimal string in the item's base unit. */
  quantity,
})
export type StockMovementCaptureLine = z.infer<
  typeof StockMovementCaptureLineSchema
>

export const StockMovementCapturePatchSchema = z.object({
  type: z.enum(STOCK_MOVEMENT_TYPES),
  sourceType: z
    .string()
    .trim()
    .max(40)
    .regex(/^[a-z][a-z0-9_]*$/)
    .optional(),
  /** Client uuid of the source document (e.g. the offline invoice). */
  sourceId: id.optional(),
  sourceRef: z.string().trim().min(1).max(64).optional(),
  note: z.string().trim().min(1).max(500).optional(),
  /**
   * Adjustment only (Phase 3): which way the stock moves. `gain`
   * adds to the line's location, `loss` removes from it. The stock
   * engine fills the other side from the system ADJUSTMENT location
   * (resolveSides). A transfer capture must NOT set this — it carries
   * both locations per line instead.
   */
  direction: z.enum(["gain", "loss"]).optional(),
  lines: z.array(StockMovementCaptureLineSchema).min(1).max(1000),
  capturedAt: datetime.optional(),
})
export type StockMovementCapturePatch = z.infer<
  typeof StockMovementCapturePatchSchema
>

/* ---------- pull ---------- */

export const PullQuerySchema = z.object({
  /** Opaque checkpoint returned by a previous pull (a change_id). Omit for "from the beginning". Clients must never parse it. */
  checkpoint: z.string().optional(),
  limit: z.coerce
    .number()
    .int()
    .min(1)
    .max(SYNC_PULL_MAX_LIMIT)
    .default(500),
  /** The phone's device id (uuid), for per-device sync_state. */
  deviceId: z.string().uuid().optional(),
})
export type PullQuery = z.infer<typeof PullQuerySchema>

export const SyncChangeSchema = z.object({
  entity: SyncEntitySchema,
  id,
  op: z.enum(SYNC_CHANGE_OPS),
  data: z.record(z.string(), z.unknown()).optional(),
  version: z.number().int().min(0),
  changeId: z.number().int().min(0),
})
export type SyncChange = z.infer<typeof SyncChangeSchema>

export const PullResponseSchema = z.object({
  changes: z.array(SyncChangeSchema),
  checkpoint: z.string(),
  hasMore: z.boolean(),
  syncWindowEnd: datetime,
})
export type PullResponse = z.infer<typeof PullResponseSchema>

/* ---------- status ---------- */

export const SyncStatusQuerySchema = z.object({
  deviceId: id,
})
export type SyncStatusQuery = z.infer<typeof SyncStatusQuerySchema>

export const SyncStatusResponseSchema = z.object({
  deviceId: id,
  tenantId: id,
  lastCheckpoint: z.string().nullable(),
  lastSyncAt: datetime.nullable(),
  /** Server-side captures still awaiting promotion (Phase 2). */
  pendingCount: z.number().int().min(0),
  schemaVersion: z.number().int().min(1),
  serverTime: datetime,
})
export type SyncStatusResponse = z.infer<typeof SyncStatusResponseSchema>

/* ---------- capture DTO ---------- */

export const SyncCaptureDtoSchema = z.object({
  id,
  orgId: id,
  entity: SyncEntitySchema,
  entityId: id,
  status: z.enum(SYNC_CAPTURE_STATUSES),
  payload: z.record(z.string(), z.unknown()),
  expiresAt: datetime.nullable(),
  /** Phase 2: the posted domain document this capture became (null until promoted). */
  postedDocumentId: id.nullable(),
  /** Phase 2: domain code of the last promotion failure (null when never failed). */
  promotionErrorCode: z.string().nullable(),
  /** Phase 3: when a held promotion lease lapses (null unless PROMOTING). */
  promotionLeaseExpiresAt: datetime.nullable().optional(),
  createdAt: datetime,
  updatedAt: datetime,
})
export type SyncCaptureDto = z.infer<typeof SyncCaptureDtoSchema>

/* ---------- Phase 2: capture promotion ---------- */

/**
 * POST /sync/captures/:captureId/promote. No body: the capture IS the
 * request (its stored patch is the price snapshot / promise / delta).
 * The response carries the posted document id — a replay of an
 * already-PROMOTED capture returns this same id (duplicate, never a
 * second posting). Failures are per-capture, with the domain code in
 * `reasonCode` and the capture left FAILED (retryable) or EXPIRED.
 */
export const PromoteCaptureResponseSchema = z.object({
  captureId: id,
  entity: SyncEntitySchema,
  status: z.enum(SYNC_CAPTURE_STATUSES),
  /** The posted domain document (invoice / payment / stock movement). Null when promotion failed. */
  postedDocumentId: id.nullable(),
  /** Human document number of the posted document, when one exists (e.g. INV-000123). */
  postedNumber: z.string().nullable(),
  reason: z.string().optional(),
  reasonCode: z.string().optional(),
})
export type PromoteCaptureResponse = z.infer<
  typeof PromoteCaptureResponseSchema
>

/** What promotion writes next to the capture: the change_log row for the posted document. */
export const PromotionResultSchema = PromoteCaptureResponseSchema
export type PromotionResult = z.infer<typeof PromotionResultSchema>

/* ---------- Phase 2: bootstrap ---------- */

/**
 * GET /sync/bootstrap — full snapshot for a new device, an expired
 * checkpoint (410 from pull), or a new scope. It is a pull from the
 * beginning: the same change_log rows, paged the same way, plus the
 * counts the phone needs to show progress. It NEVER 410s. The phone
 * replaces its local store, then advances its checkpoint only after
 * durably applying the page (same rule as pull). History older than
 * the 90-day tombstone retention is not in the feed — a device that
 * needs older data is out of scope for this endpoint.
 */
export const BootstrapQuerySchema = z.object({
  /** Opaque cursor (a change_id) for paging the snapshot. Omit for the first page. */
  cursor: z.string().optional(),
  limit: z.coerce
    .number()
    .int()
    .min(1)
    .max(SYNC_BOOTSTRAP_MAX_LIMIT)
    .default(500),
  /** The phone's device id (uuid), for per-device sync_state. */
  deviceId: z.string().uuid().optional(),
})
export type BootstrapQuery = z.infer<typeof BootstrapQuerySchema>

export const BootstrapResponseSchema = z.object({
  changes: z.array(SyncChangeSchema),
  checkpoint: z.string(),
  hasMore: z.boolean(),
  /** Change counts per entity in the snapshot (for progress UI). */
  counts: z.record(z.string(), z.number().int().min(0)),
  /** Server-side captures still awaiting promotion at snapshot time. */
  pendingCount: z.number().int().min(0),
  schemaVersion: z.number().int().min(1),
  serverTime: datetime,
})
export type BootstrapResponse = z.infer<typeof BootstrapResponseSchema>

/* ---------- Phase 2: conflicts ---------- */

/**
 * GET /sync/conflicts/:mutationId. A conflict is a stored failed
 * result: the mutation replayed with a stale baseVersion
 * (SYNC_VERSION_CONFLICT). The server returns the server version and
 * row, the phone's patch (stored with the failed result — the server
 * keeps no other copy of the outbox entry), the field-level diff
 * (shallow, JSON-compared), and the rule that fired. The phone owns
 * the resolution UI; the server owns the re-apply.
 */
export const SyncConflictSchema = z.object({
  mutationId: id,
  entity: SyncEntitySchema,
  entityId: id,
  baseVersion: z.number().int().min(0).nullable(),
  serverVersion: z.number().int().min(0),
  serverData: z.record(z.string(), z.unknown()),
  /** The phone's patch, as replayed. Absent when the failed result predates Phase 2 storage. */
  clientPatch: z.record(z.string(), z.unknown()).optional(),
  /** Top-level keys whose client value differs from the server row. */
  changedFields: z.array(z.string()),
  reasonCode: z.string(),
  reason: z.string(),
  status: z.enum(["open", "resolved"]),
})
export type SyncConflict = z.infer<typeof SyncConflictSchema>

/**
 * POST /sync/conflicts/:mutationId/resolve. `resolutionId` is a fresh
 * client UUIDv7 and IS the idempotency key for the resolution: a
 * replay returns the stored outcome. keepMine re-applies the stored
 * client patch at the server version; keepTheirs accepts the server
 * row (no write); merge applies `patch` over the stored client patch
 * at the server version. merge requires `patch`.
 */
export const ResolveConflictRequestSchema = z.object({
  resolutionId: id,
  resolution: z.enum(SYNC_CONFLICT_RESOLUTIONS),
  patch: z.record(z.string(), z.unknown()).optional(),
})
export type ResolveConflictRequest = z.infer<
  typeof ResolveConflictRequestSchema
>

export const ResolveConflictResponseSchema = z.object({
  mutationId: id,
  resolutionId: id,
  resolution: z.enum(SYNC_CONFLICT_RESOLUTIONS),
  status: z.enum(["resolved", "duplicate"]),
  /** The re-applied mutation's result (keepMine / merge only). */
  result: MutationResultSchema.optional(),
})
export type ResolveConflictResponse = z.infer<
  typeof ResolveConflictResponseSchema
>

/* ---------- Phase 2: attachments ---------- */

/**
 * POST /sync/attachments/presign. The file itself never passes
 * through the API: the server returns a short-lived presigned PUT
 * URL to S3-compatible storage and the phone uploads direct. The
 * key is server-chosen and tenant-scoped (`orgs/{orgId}/...`) — the
 * client never supplies a path. The server verifies size / type /
 * tenant on presign; the object is verified again when it is later
 * attached to a document (Phase 3 confirm step — there is no
 * server-side confirm endpoint yet, so an uploaded object is
 * unreferenced until then).
 */
export const PresignAttachmentRequestSchema = z.object({
  fileName: z.string().trim().min(1).max(255),
  contentType: z.enum(SYNC_ATTACHMENT_ALLOWED_TYPES),
  sizeBytes: z
    .number()
    .int()
    .min(1)
    .max(SYNC_ATTACHMENT_MAX_BYTES),
  /** The record this attachment belongs to (for the key prefix + audit). */
  entity: SyncEntitySchema.optional(),
  entityId: id.optional(),
})
export type PresignAttachmentRequest = z.infer<
  typeof PresignAttachmentRequestSchema
>

export const PresignAttachmentResponseSchema = z.object({
  /** Presigned PUT URL (15 minutes). PUT the raw bytes with Content-Type set. */
  uploadUrl: z.string().url(),
  /** Object key in the bucket (tenant-scoped, server-chosen). */
  key: z.string(),
  expiresAt: datetime,
  maxBytes: z.number().int().min(1),
  /** Phase 3: the persisted sync_attachments row for this presign (confirm looks it up by `key`). */
  attachmentId: id.optional(),
})
export type PresignAttachmentResponse = z.infer<
  typeof PresignAttachmentResponseSchema
>

/* ---------- Phase 3: attachment confirm ---------- */

/**
 * POST /sync/attachments/:key/confirm. The key is the server-chosen
 * object key returned by presign (URL-encoded in the path). The
 * server re-checks the object in storage (HEAD): it must exist, be
 * unexpired, and match the presigned size/type. `contentType` /
 * `sizeBytes` are what the phone actually uploaded — when supplied
 * they must match the presigned values too, or the confirm fails
 * with SYNC_ATTACHMENT_MISMATCH instead of silently linking a
 * different file. On success the attachment is CONFIRMED and linked
 * to its parent record; an unconfirmed presign expires and is
 * reported by GET /sync/health, never silently attached.
 */
export const ConfirmAttachmentRequestSchema = z.object({
  parentEntity: SyncEntitySchema,
  parentEntityId: id,
  contentType: z.string().optional(),
  sizeBytes: z.number().int().min(1).optional(),
})
export type ConfirmAttachmentRequest = z.infer<
  typeof ConfirmAttachmentRequestSchema
>

export const SyncAttachmentDtoSchema = z.object({
  id,
  orgId: id,
  key: z.string(),
  fileName: z.string(),
  contentType: z.string(),
  sizeBytes: z.number().int().min(0),
  status: z.enum(["PRESIGNED", "CONFIRMED", "EXPIRED", "FAILED"]),
  parentEntity: SyncEntitySchema.nullable(),
  parentEntityId: id.nullable(),
  expiresAt: datetime,
  confirmedAt: datetime.nullable(),
  createdAt: datetime,
  updatedAt: datetime,
})
export type SyncAttachmentDto = z.infer<typeof SyncAttachmentDtoSchema>

export const ConfirmAttachmentResponseSchema = z.object({
  attachment: SyncAttachmentDtoSchema,
})
export type ConfirmAttachmentResponse = z.infer<
  typeof ConfirmAttachmentResponseSchema
>

/* ---------- Phase 3: capture recovery ---------- */

/**
 * POST /sync/captures/:captureId/recover. Clears a STALE promotion
 * lease (a promote that crashed mid-saga) so the capture returns to
 * FAILED and can be retried. A live lease is refused with
 * SYNC_PROMOTION_IN_FLIGHT; a capture that is not PROMOTING is
 * returned unchanged.
 */
export const RecoverCaptureResponseSchema = z.object({
  captureId: id,
  entity: SyncEntitySchema,
  status: z.enum(SYNC_CAPTURE_STATUSES),
  reason: z.string().optional(),
  reasonCode: z.string().optional(),
})
export type RecoverCaptureResponse = z.infer<
  typeof RecoverCaptureResponseSchema
>

/* ---------- Phase 3: sync health + reconciliation ---------- */

export const ReconciliationFindingSchema = z.object({
  code: z.string(),
  severity: z.enum(["info", "warning", "drift"]),
  message: z.string(),
  captureId: id.optional(),
  entity: SyncEntitySchema.optional(),
})
export type ReconciliationFinding = z.infer<
  typeof ReconciliationFindingSchema
>

export const ReconciliationRunDtoSchema = z.object({
  id,
  orgId: id,
  status: z.enum(["running", "succeeded", "failed", "drift"]),
  findings: z.array(ReconciliationFindingSchema),
  counts: z.record(z.string(), z.number()),
  startedAt: datetime,
  finishedAt: datetime.nullable(),
})
export type ReconciliationRunDto = z.infer<
  typeof ReconciliationRunDtoSchema
>

export const SyncHealthResponseSchema = z.object({
  tenantId: id,
  serverTime: datetime,
  capturesByStatus: z.record(z.string(), z.number()),
  /** Captures stuck PROMOTING past their lease (recoverable). */
  stalePromotingCount: z.number().int().min(0),
  /** Server-side captures still awaiting promotion. */
  pendingCount: z.number().int().min(0),
  failedCount: z.number().int().min(0),
  /** Attachments presigned but never confirmed (orphaned uploads). */
  unconfirmedAttachmentCount: z.number().int().min(0),
  lastSyncPerDevice: z.array(
    z.object({
      deviceId: z.string(),
      userId: id,
      lastCheckpoint: z.string().nullable(),
      lastSyncAt: datetime.nullable(),
    })
  ),
  lastReconciliation: ReconciliationRunDtoSchema.nullable(),
  /** Hash-chained audit log: entries verified, and whether the chain is intact. */
  auditChainEntries: z.number().int().min(0),
  auditChainOk: z.boolean(),
})
export type SyncHealthResponse = z.infer<typeof SyncHealthResponseSchema>

/* ---------- Phase 3: PowerSync token ---------- */

/**
 * GET /sync/powersync/token. Issues a short-lived JWT the phone
 * presents to PowerSync as its connector auth. The streams
 * themselves (SQL + parameters) live in PowerSync Cloud / the
 * self-hosted config — see apps/server sync.powersync.ts. When the
 * server has no PowerSync key configured this fails with
 * SYNC_POWERSYNC_NOT_CONFIGURED and the phone keeps using
 * checkpoint pull; live sync is an addition, never a requirement.
 */
export const PowerSyncTokenResponseSchema = z.object({
  token: z.string(),
  expiresAt: datetime,
  /** PowerSync endpoint the phone should connect to (null when unset — the app's own config applies). */
  endpoint: z.string().nullable(),
  streams: z.array(z.string()),
})
export type PowerSyncTokenResponse = z.infer<
  typeof PowerSyncTokenResponseSchema
>

/** The sync protocol version the phone must speak. */
export const SyncSchemaVersionSchema = z.literal(SYNC_SCHEMA_VERSION)
