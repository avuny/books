import { z } from "@avuny/zod"
import { CustomerPaymentMethodSchema } from "../customer-payment/schemas.js"
import {
  CreateSalesOrderSchema,
  UpdateSalesOrderSchema,
} from "../sales-order/schemas.js"
import { STOCK_MOVEMENT_TYPES } from "../stock-movement/constants.js"
import {
  SYNC_CAPTURE_STATUSES,
  SYNC_CHANGE_OPS,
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
  locationId: id.optional(),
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
  createdAt: datetime,
  updatedAt: datetime,
})
export type SyncCaptureDto = z.infer<typeof SyncCaptureDtoSchema>

/** The sync protocol version the phone must speak. */
export const SyncSchemaVersionSchema = z.literal(SYNC_SCHEMA_VERSION)
