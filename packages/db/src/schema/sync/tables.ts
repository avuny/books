import {
    bigint,
    bigserial,
    index,
    jsonb,
    pgTable,
    primaryKey,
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
 * 422. Integrity: the primary key is (org_id, idempotency_key) — keys
 * are client-supplied, so two orgs may legitimately use the same key
 * and must never collide or be served each other's stored response.
 * `payload_hash` is a SHA-256 of the canonical JSON of the mutation
 * envelope (see sync.rules). Not expressible here: retention purge
 * (90 days) is a Phase 3 ops job.
 */
export const syncAppliedMutations = pgTable(
    "sync_applied_mutations",
    {
        idempotencyKey: text("idempotency_key").notNull(),
        orgId: orgRef(),
        payloadHash: text("payload_hash").notNull(),
        result: jsonb("result").notNull(),
        createdAt: createdAt(),
    },
    (t) => [primaryKey({ columns: [t.orgId, t.idempotencyKey] })]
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
 * `posted_document_id` (migration 0067) is written by the Phase 2
 * promotion step: the id of the posted domain document (invoice,
 * payment, or stock movement) the capture became. A replay of a
 * PROMOTED capture returns this id instead of posting twice.
 * `promotion_error_code` records the last promotion failure's domain
 * code so the phone can show a visible reason; corrections are
 * reversing entries on the posted document, never edits here.
 * `promotion_started_at` / `promotion_lease_expires_at` (migration
 * 0068, Phase 3) are the promotion lease: promoteCapture claims the
 * capture (status PROMOTING + a 15-minute lease) so a second
 * concurrent promote is refused with SYNC_PROMOTION_IN_FLIGHT
 * instead of racing the saga. A lease that outlives its worker is
 * stale — POST /sync/captures/:captureId/recover clears it.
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
        promotionStartedAt: timestamptz("promotion_started_at"),
        promotionLeaseExpiresAt: timestamptz("promotion_lease_expires_at"),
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
        index("ix_sync_captures_promoting").on(
            t.orgId,
            t.status,
            t.promotionLeaseExpiresAt
        ),
    ]
)
export type SyncCapture = typeof syncCaptures.$inferSelect
export type NewSyncCapture = typeof syncCaptures.$inferInsert

/**
 * SYNC_ATTACHMENTS (migration 0068, Phase 3): one row per presigned
 * upload. Presign creates the row (status PRESIGNED, server-chosen
 * tenant-scoped `key`); confirm verifies the object in storage and
 * flips it to CONFIRMED with its parent record. A presign that is
 * never confirmed stays PRESIGNED past its expiry and is surfaced
 * by GET /sync/health as an orphaned upload — never silently linked.
 * The parent is a soft reference (entity + id, no FK): the parent
 * may be a client uuid with no server row yet.
 */
export const syncAttachments = pgTable(
    "sync_attachments",
    {
        id: pk(),
        orgId: orgRef(),
        key: text("key").notNull(),
        fileName: text("file_name").notNull(),
        contentType: text("content_type").notNull(),
        sizeBytes: bigint("size_bytes", { mode: "number" }).notNull(),
        status: text("status").notNull().default("PRESIGNED"),
        parentEntity: text("parent_entity"),
        parentEntityId: uuid("parent_entity_id"),
        confirmedAt: timestamptz("confirmed_at"),
        expiresAt: timestamptz("expires_at").notNull(),
        ...timestamps(),
    },
    (t) => [
        check(
            "ck_sync_attachments_status",
            sql`${t.status} IN ('PRESIGNED', 'CONFIRMED', 'EXPIRED', 'FAILED')`
        ),
        index("ix_sync_attachments_org_key").on(t.orgId, t.key),
        index("ix_sync_attachments_org_parent").on(
            t.orgId,
            t.parentEntity,
            t.parentEntityId
        ),
        index("ix_sync_attachments_org_status").on(t.orgId, t.status),
    ]
)
export type SyncAttachment = typeof syncAttachments.$inferSelect
export type NewSyncAttachment = typeof syncAttachments.$inferInsert

/**
 * SYNC_AUDIT_CHAIN (migration 0068, Phase 3): hash-chained
 * append-only audit entries for sync events. Each row carries the
 * SHA-256 of (prev_hash || canonical payload) and a per-org `seq`
 * (unique per org, so a gap is detectable). This is IN ADDITION to
 * platform_audit_events / the activity log, which it does not
 * replace — those stay the human audit trail; the chain is the
 * tamper-evidence layer the reconciliation job verifies
 * (see sync.audit-chain.ts). Rows are never updated or deleted.
 */
export const syncAuditChain = pgTable(
    "sync_audit_chain",
    {
        id: bigserial("id", { mode: "number" }).primaryKey(),
        orgId: orgRef(),
        seq: bigint("seq", { mode: "number" }).notNull(),
        prevHash: text("prev_hash"),
        entryHash: text("entry_hash").notNull(),
        event: text("event").notNull(),
        resourceId: uuid("resource_id"),
        payload: jsonb("payload").notNull(),
        createdAt: createdAt(),
    },
    (t) => [
        index("ix_sync_audit_chain_org_seq").on(t.orgId, t.seq),
        uniqueIndex("ux_sync_audit_chain_org_seq").on(t.orgId, t.seq),
    ]
)
export type SyncAuditChainEntry = typeof syncAuditChain.$inferSelect
export type NewSyncAuditChainEntry = typeof syncAuditChain.$inferInsert

/**
 * SYNC_RECONCILIATION_RUNS (migration 0068, Phase 3): one row per
 * reconciliation run, with its drift findings as JSON. The daily
 * job (scheduled_jobs key `sync_reconciliation`) and the manual
 * POST /sync/reconciliation/run endpoint both write here; GET
 * /sync/health surfaces the latest run. A run with status `drift`
 * means findings of severity `drift` were found — the data is
 * flagged, never auto-corrected.
 */
export const syncReconciliationRuns = pgTable(
    "sync_reconciliation_runs",
    {
        id: pk(),
        orgId: orgRef(),
        startedAt: timestamptz("started_at").notNull(),
        finishedAt: timestamptz("finished_at"),
        status: text("status").notNull().default("running"),
        findings: jsonb("findings").notNull(),
        counts: jsonb("counts").notNull(),
    },
    (t) => [
        check(
            "ck_sync_reconciliation_runs_status",
            sql`${t.status} IN ('running', 'succeeded', 'failed', 'drift')`
        ),
        index("ix_sync_reconciliation_runs_org_started").on(
            t.orgId,
            t.startedAt
        ),
    ]
)
export type SyncReconciliationRun = typeof syncReconciliationRuns.$inferSelect
export type NewSyncReconciliationRun = typeof syncReconciliationRuns.$inferInsert

/** Re-exported for the repository's status type. */
export const SYNC_MUTATION_STATUS_VALUES = SYNC_MUTATION_STATUSES
