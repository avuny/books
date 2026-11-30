import {
    bigint,
    bigserial,
    index,
    jsonb,
    pgTable,
    text,
    uniqueIndex,
    uuid,
    check,
} from "drizzle-orm/pg-core"
import { sql } from "drizzle-orm"
import {
    SYNC_CAPTURE_STATUSES,
    SYNC_CHANGE_OPS,
    SYNC_ENTITIES,
    SYNC_MUTATION_STATUSES,
} from "@avuny/contracts/sync"
import { createdAt, pk, timestamps, timestamptz } from "../_helpers.js"
import { orgRef } from "../organization/organizations.js"

/**
 * SYNC_CHANGE_LOG: the commit-ordered change feed every delta pull reads.
 * Flow: written in the SAME transaction as the data change it describes
 * (one row per applied mutation, plus rows written by online domain
 * services in Phase 2). Clients never read updated_at as a cursor:
 * timestamps are assigned before commit, so a long transaction can
 * commit with a value older than a cursor a client already passed.
 * Integrity: change_id is a monotonic BIGSERIAL — the pull checkpoint
 * is this id, opaque to clients. `version` is the per-entity server
 * version the phone sends back as baseVersion (409 on mismatch).
 * `client_entity_id` / `server_entity_id` record the offline UUIDv7 ->
 * server id remap for creates. Rows are never updated or deleted
 * (retention purge is a Phase 3 ops job, not application code).
 * Not expressible here: tenant scoping is enforced by the service
 * (every read filters org_id); no RLS policy exists in this repo yet.
 */
export const syncChangeLog = pgTable(
    "sync_change_log",
    {
        changeId: bigserial("change_id", { mode: "number" }).primaryKey(),
        orgId: orgRef(),
        entity: text("entity").notNull(),
        entityId: uuid("entity_id").notNull(),
        clientEntityId: uuid("client_entity_id"),
        serverEntityId: uuid("server_entity_id"),
        op: text("op").notNull(),
        payload: jsonb("payload").notNull(),
        version: bigint("version", { mode: "number" }).notNull().default(1),
        actorId: uuid("actor_id"),
        deviceId: text("device_id"),
        createdAt: createdAt(),
    },
    (t) => [
        check(
            "ck_sync_change_log_entity",
            sql`${t.entity} IN (${sql.raw(SYNC_ENTITIES.map((e) => `'${e}'`).join(", "))})`
        ),
        check(
            "ck_sync_change_log_op",
            sql`${t.op} IN (${sql.raw(SYNC_CHANGE_OPS.map((o) => `'${o}'`).join(", "))})`
        ),
        index("ix_sync_change_log_org_change").on(t.orgId, t.changeId),
        index("ix_sync_change_log_org_entity").on(
            t.orgId,
            t.entity,
            t.entityId
        ),
    ]
)
export type SyncChangeLog = typeof syncChangeLog.$inferSelect
export type NewSyncChangeLog = typeof syncChangeLog.$inferInsert

/**
 * SYNC_APPLIED_MUTATIONS: the idempotency ledger (Stripe contract, 90-day
 * retention). Flow: claimed with INSERT ... ON CONFLICT DO NOTHING
 * RETURNING inside the same transaction as the apply, so exactly one
 * request wins a race. A replay returns the stored `result` (duplicate,
 * no second posting); the same key with a different payload hash is a
 * 422. Integrity: the key is scoped to the tenant — one tenant can
 * never be served another tenant's stored response. `payload_hash` is
 * a stable JSON hash of the mutation envelope (see sync.rules).
 * Not expressible here: retention purge (90 days) is a Phase 3 ops job.
 */
export const syncAppliedMutations = pgTable(
    "sync_applied_mutations",
    {
        idempotencyKey: text("idempotency_key").primaryKey(),
        orgId: orgRef(),
        payloadHash: text("payload_hash").notNull(),
        result: jsonb("result").notNull(),
        createdAt: createdAt(),
    },
    (t) => [index("ix_sync_applied_mutations_org").on(t.orgId)]
)
export type SyncAppliedMutation = typeof syncAppliedMutations.$inferSelect
export type NewSyncAppliedMutation = typeof syncAppliedMutations.$inferInsert

/**
 * SYNC_STATE: per-device sync position.
 * Flow: upserted by pull (last_checkpoint advances only after the phone
 * durably applied the pulled changes — the phone enforces that, the
 * server just stores the position). One row per (tenant, user, device).
 */
export const syncState = pgTable(
    "sync_state",
    {
        orgId: orgRef(),
        userId: uuid("user_id").notNull(),
        deviceId: text("device_id").notNull(),
        lastCheckpoint: text("last_checkpoint"),
        lastSyncAt: timestamptz("last_sync_at"),
        schemaVersion: bigint("schema_version", { mode: "number" })
            .notNull()
            .default(1),
        ...timestamps(),
    },
    (t) => [
        uniqueIndex("ux_sync_state_org_user_device").on(
            t.orgId,
            t.userId,
            t.deviceId
        ),
    ]
)
export type SyncState = typeof syncState.$inferSelect
export type NewSyncState = typeof syncState.$inferInsert

/**
 * SYNC_TOMBSTONES: every delete, so a delta pull can tell a phone to
 * drop a row it cached. Flow: written in the same transaction as the
 * soft/hard delete. `change_id` links the tombstone to its position in
 * the change feed; a pull whose checkpoint predates the oldest
 * tombstone gets 410 Gone + full resync. Retained 90 days.
 */
export const syncTombstones = pgTable(
    "sync_tombstones",
    {
        id: pk(),
        orgId: orgRef(),
        entity: text("entity").notNull(),
        entityId: uuid("entity_id").notNull(),
        changeId: bigint("change_id", { mode: "number" }).notNull(),
        deletedAt: timestamptz("deleted_at").notNull().defaultNow(),
    },
    (t) => [
        check(
            "ck_sync_tombstones_entity",
            sql`${t.entity} IN (${sql.raw(SYNC_ENTITIES.map((e) => `'${e}'`).join(", "))})`
        ),
        index("ix_sync_tombstones_org_change").on(t.orgId, t.changeId),
        uniqueIndex("ux_sync_tombstones_org_entity_row").on(
            t.orgId,
            t.entity,
            t.entityId
        ),
    ]
)
export type SyncTombstone = typeof syncTombstones.$inferSelect
export type NewSyncTombstone = typeof syncTombstones.$inferInsert

/**
 * SYNC_CAPTURES: server-side records of offline POS captures that
 * cannot yet become domain rows.
 * Flow: a sales-invoice draft, a customer-payment capture, or an
 * append-only stock-movement capture replayed via POST /sync/mutations
 * lands here with status CAPTURED. Nothing here is posted: no journal
 * entry, no stock deduction, no payment allocation, no invoice number.
 * Why a separate table: the existing sales-invoice create path rejects
 * DRAFT orders and requires POSTED delivery lines, and the
 * customer-payment create path only allocates against POSTED invoices,
 * so there is no honest domain row to write in Phase 1. Phase 2
 * promotes a capture (new offline-draft paths in those services):
 * re-validate at replay (stock at replay, price/tax snapshot vs
 * current master, credit limit, period open, duplicate number,
 * double-entry balance, RBAC), then post in one server transaction
 * and flip the capture to PROMOTED with the posted document id.
 * `expires_at` is set only for customer_payment captures:
 * capturedAt + 72h. An expired capture is never promoted; the phone
 * shows it failed with SYNC_PAYMENT_EXPIRED and the seller bears it.
 * `posted_document_id` (migration 0058) is written by the Phase 2
 * promotion step: the id of the posted domain document (invoice,
 * payment, or stock movement) the capture became. A replay of a
 * PROMOTED capture returns this id instead of posting twice.
 * `promotion_error_code` records the last promotion failure's domain
 * code so the phone can show a visible reason; corrections are
 * reversing entries on the posted document, never edits here.
 * Integrity: status is text + CHECK from the contracts constants
 * (not a pgEnum — Postgres cannot drop enum values).
 */
export const syncCaptures = pgTable(
    "sync_captures",
    {
        id: pk(),
        orgId: orgRef(),
        entity: text("entity").notNull(),
        entityId: uuid("entity_id").notNull(),
        status: text("status").notNull().default("CAPTURED"),
        payload: jsonb("payload").notNull(),
        expiresAt: timestamptz("expires_at"),
        postedDocumentId: uuid("posted_document_id"),
        promotionErrorCode: text("promotion_error_code"),
        ...timestamps(),
    },
    (t) => [
        check(
            "ck_sync_captures_entity",
            sql`${t.entity} IN (${sql.raw(SYNC_ENTITIES.map((e) => `'${e}'`).join(", "))})`
        ),
        check(
            "ck_sync_captures_status",
            sql`${t.status} IN (${sql.raw(SYNC_CAPTURE_STATUSES.map((s) => `'${s}'`).join(", "))})`
        ),
        uniqueIndex("ux_sync_captures_org_entity_row").on(
            t.orgId,
            t.entity,
            t.entityId
        ),
        index("ix_sync_captures_org_status").on(t.orgId, t.status),
        index("ix_sync_captures_posted_document").on(t.postedDocumentId),
    ]
)
export type SyncCapture = typeof syncCaptures.$inferSelect
export type NewSyncCapture = typeof syncCaptures.$inferInsert

/** Re-exported for the repository's status type. */
export const SYNC_MUTATION_STATUS_VALUES = SYNC_MUTATION_STATUSES
