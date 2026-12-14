import { and, asc, desc, eq, gt, isNull, lt, or, sql } from "drizzle-orm"
import {
  syncAppliedMutations,
  syncAttachments,
  syncAuditChain,
  syncCaptures,
  syncChangeLog,
  syncReconciliationRuns,
  syncState,
  syncTombstones,
  type DB,
  type NewSyncAppliedMutation,
  type NewSyncAttachment,
  type NewSyncAuditChainEntry,
  type NewSyncCapture,
  type NewSyncChangeLog,
  type NewSyncReconciliationRun,
  type NewSyncTombstone,
  type SyncAppliedMutation,
  type SyncAttachment,
  type SyncAuditChainEntry,
  type SyncCapture,
  type SyncChangeLog,
  type SyncReconciliationRun,
  type SyncState,
  type SyncTombstone,
  type Tx,
} from "@avuny/db"
import type {
  SyncCaptureStatus,
  SyncEntity,
} from "@avuny/contracts/sync"

// ── factory ───────────────────────────────────────────────────────────

export function createSyncRepository({ db }: { db: DB }) {
  const exec = (tx?: Tx): DB | Tx => tx ?? db

  return {
    transaction<T>(fn: (tx: Tx) => Promise<T>): Promise<T> {
      // Production (Neon HTTP) has no real transactions: createDbClient
      // replaces this with a short-lived Neon WebSocket pool per
      // transaction (real BEGIN/COMMIT/ROLLBACK on one connection).
      // Write as if the transaction is real — one repo.transaction per
      // mutation (claim + apply + change_log + audit, all or nothing) —
      // and do NOT rely on local-test runs to prove atomicity: the
      // local test proxy with LOCAL_NEON_WS_PORT unset is a
      // pass-through with NO rollback on failure.
      return db.transaction(fn)
    },

    // ── applied_mutations (idempotency) ──────────────────────────────

    async findApplied(
      orgId: string,
      idempotencyKey: string,
      tx?: Tx
    ): Promise<SyncAppliedMutation | null> {
      const [row] = await exec(tx)
        .select()
        .from(syncAppliedMutations)
        .where(
          and(
            eq(syncAppliedMutations.orgId, orgId),
            eq(syncAppliedMutations.idempotencyKey, idempotencyKey)
          )
        )
        .limit(1)
      return row ?? null
    },

    /**
     * Claim the key in the same transaction as the apply.
     * INSERT ... ON CONFLICT DO NOTHING RETURNING: exactly one request
     * wins a race; a lost race returns null and the caller re-reads the
     * stored result (duplicate) instead of applying twice.
     */
    async claimApplied(
      values: NewSyncAppliedMutation,
      tx?: Tx
    ): Promise<SyncAppliedMutation | null> {
      const [row] = await exec(tx)
        .insert(syncAppliedMutations)
        .values(values)
        .onConflictDoNothing()
        .returning()
      return row ?? null
    },

    /**
     * Replace the placeholder result claimed for a key with the final
     * per-entry result, in the same transaction as the apply. A replay
     * returns this stored result (as `duplicate`).
     */
    async updateAppliedResult(
      orgId: string,
      idempotencyKey: string,
      result: Record<string, unknown>,
      tx?: Tx
    ): Promise<void> {
      await exec(tx)
        .update(syncAppliedMutations)
        .set({ result })
        .where(
          and(
            eq(syncAppliedMutations.orgId, orgId),
            eq(syncAppliedMutations.idempotencyKey, idempotencyKey)
          )
        )
    },

    // ── change_log ───────────────────────────────────────────────────

    async insertChange(
      values: Omit<NewSyncChangeLog, "changeId" | "createdAt">,
      tx?: Tx
    ): Promise<SyncChangeLog> {
      const [row] = await exec(tx)
        .insert(syncChangeLog)
        .values(values)
        .returning()
      if (!row) throw new Error("change_log insert returned no row")
      return row
    },

    /** Latest server version for one entity row (null = never changed). Matches on the server id OR the client UUIDv7: change_log rows carry both, and a phone always addresses a row by its client id. */
    async latestVersion(
      orgId: string,
      entity: SyncEntity,
      entityId: string,
      tx?: Tx
    ): Promise<number | null> {
      const [row] = await exec(tx)
        .select({ version: syncChangeLog.version })
        .from(syncChangeLog)
        .where(
          and(
            eq(syncChangeLog.orgId, orgId),
            eq(syncChangeLog.entity, entity),
            or(
              eq(syncChangeLog.entityId, entityId),
              eq(syncChangeLog.clientEntityId, entityId)
            )
          )
        )
        .orderBy(desc(syncChangeLog.changeId))
        .limit(1)
      return row?.version ?? null
    },

    /**
     * Resolve a client UUIDv7 to the server id created for it (recorded
     * on the change_log row when the create was applied). Null when the
     * phone's create has not replayed yet — callers must then fail the
     * dependent mutation visibly (SYNC_ENTITY_NOT_FOUND), never invent
     * an id.
     */
    async resolveServerId(
      orgId: string,
      entity: SyncEntity,
      clientEntityId: string,
      tx?: Tx
    ): Promise<string | null> {
      const [row] = await exec(tx)
        .select({ serverEntityId: syncChangeLog.serverEntityId })
        .from(syncChangeLog)
        .where(
          and(
            eq(syncChangeLog.orgId, orgId),
            eq(syncChangeLog.entity, entity),
            eq(syncChangeLog.clientEntityId, clientEntityId)
          )
        )
        .orderBy(desc(syncChangeLog.changeId))
        .limit(1)
      return row?.serverEntityId ?? null
    },

    async listChanges(
      orgId: string,
      afterChangeId: number | null,
      limit: number,
      tx?: Tx
    ): Promise<SyncChangeLog[]> {
      return exec(tx)
        .select()
        .from(syncChangeLog)
        .where(
          and(
            eq(syncChangeLog.orgId, orgId),
            afterChangeId !== null
              ? gt(syncChangeLog.changeId, afterChangeId)
              : undefined
          )
        )
        .orderBy(asc(syncChangeLog.changeId))
        .limit(limit + 1)
    },

    /**
     * Phase 2: latest change_log row for a posted domain id (used to
     * recover the posted document's number on a promotion replay).
     */
    async findChangeByServerEntity(
      orgId: string,
      entity: SyncEntity,
      serverEntityId: string,
      tx?: Tx
    ): Promise<SyncChangeLog | null> {
      const [row] = await exec(tx)
        .select()
        .from(syncChangeLog)
        .where(
          and(
            eq(syncChangeLog.orgId, orgId),
            eq(syncChangeLog.entity, entity),
            eq(syncChangeLog.serverEntityId, serverEntityId)
          )
        )
        .orderBy(desc(syncChangeLog.changeId))
        .limit(1)
      return row ?? null
    },

    // ── tombstones ───────────────────────────────────────────────────

    async insertTombstone(
      values: Omit<NewSyncTombstone, "id" | "deletedAt">,
      tx?: Tx
    ): Promise<SyncTombstone> {
      const [row] = await exec(tx)
        .insert(syncTombstones)
        .values(values)
        .returning()
      if (!row) throw new Error("tombstone insert returned no row")
      return row
    },

    /** Oldest retained tombstone change_id (null = no tombstones). A checkpoint older than this is expired (410). */
    async oldestTombstoneChangeId(
      orgId: string,
      tx?: Tx
    ): Promise<number | null> {
      const [row] = await exec(tx)
        .select({ changeId: sql<number>`min(${syncTombstones.changeId})` })
        .from(syncTombstones)
        .where(eq(syncTombstones.orgId, orgId))
      return row?.changeId ?? null
    },

    /** Phase 3: tombstones, oldest first (reconciliation retention check). */
    async listTombstones(
      orgId: string,
      limit: number,
      tx?: Tx
    ): Promise<SyncTombstone[]> {
      return exec(tx)
        .select()
        .from(syncTombstones)
        .where(eq(syncTombstones.orgId, orgId))
        .orderBy(asc(syncTombstones.deletedAt))
        .limit(limit)
    },

    // ── captures ─────────────────────────────────────────────────────

    async insertCapture(
      values: Omit<NewSyncCapture, "id" | "createdAt" | "updatedAt">,
      tx?: Tx
    ): Promise<SyncCapture> {
      const [row] = await exec(tx)
        .insert(syncCaptures)
        .values(values)
        .returning()
      if (!row) throw new Error("sync_captures insert returned no row")
      return row
    },

    async findCapture(
      orgId: string,
      entity: SyncEntity,
      entityId: string,
      tx?: Tx
    ): Promise<SyncCapture | null> {
      const [row] = await exec(tx)
        .select()
        .from(syncCaptures)
        .where(
          and(
            eq(syncCaptures.orgId, orgId),
            eq(syncCaptures.entity, entity),
            eq(syncCaptures.entityId, entityId)
          )
        )
        .limit(1)
      return row ?? null
    },

    /** Phase 2: load a capture by its server id (the promote endpoint addresses captures, not client entity ids). */
    async findCaptureById(
      orgId: string,
      captureId: string,
      tx?: Tx
    ): Promise<SyncCapture | null> {
      const [row] = await exec(tx)
        .select()
        .from(syncCaptures)
        .where(
          and(eq(syncCaptures.orgId, orgId), eq(syncCaptures.id, captureId))
        )
        .limit(1)
      return row ?? null
    },

    /**
     * Phase 2: flip a capture to its promotion outcome in the same
     * transaction as the posting. PROMOTED carries the posted
     * document id (replay returns it, never posts twice); FAILED
     * carries the domain code of the failure (visible reason,
     * retryable); the status column itself is still the only
     * lifecycle state — this method never writes a domain row.
     *
     * Phase 3: leaving PROMOTING always clears the promotion lease
     * (a lease is only ever written by claimPromotion, below) — a
     * capture that ends PROMOTED / FAILED / EXPIRED holds no lease.
     */
    async updateCapturePromotion(
      orgId: string,
      captureId: string,
      values: {
        status: SyncCaptureStatus
        postedDocumentId?: string | null
        promotionErrorCode?: string | null
      },
      tx?: Tx
    ): Promise<void> {
      await exec(tx)
        .update(syncCaptures)
        .set({
          status: values.status,
          postedDocumentId: values.postedDocumentId ?? null,
          promotionErrorCode: values.promotionErrorCode ?? null,
          promotionStartedAt: null,
          promotionLeaseExpiresAt: null,
        })
        .where(
          and(eq(syncCaptures.orgId, orgId), eq(syncCaptures.id, captureId))
        )
    },

    /**
     * Phase 3 — promotion lease claim. Atomically moves a CAPTURED
     * (or retryable FAILED) capture to PROMOTING with a lease expiry
     * and returns the claimed row; returns null when the capture is
     * already PROMOTING with a live lease, already PROMOTED, or in a
     * terminal state. The UPDATE ... WHERE ... RETURNING is the
     * guard: two concurrent promotes of the same capture cannot
     * both claim it, and the loser gets SYNC_PROMOTION_IN_FLIGHT
     * instead of racing the saga.
     *
     * Neon HTTP has no real transactions, so this claim is also the
     * only cross-request mutual exclusion promotion has: the saga
     * steps after the claim still commit separately (see SPEC §7),
     * and a crashed claim is recovered by the lease expiry, not by
     * a rollback. The lease is deliberately short (15 minutes) and
     * reclaimable via recoverCapture.
     */
    async claimPromotion(
      orgId: string,
      captureId: string,
      leaseSeconds: number,
      tx?: Tx
    ): Promise<SyncCapture | null> {
      const now = new Date()
      const [row] = await exec(tx)
        .update(syncCaptures)
        .set({
          status: "PROMOTING",
          promotionStartedAt: now,
          promotionLeaseExpiresAt: new Date(now.getTime() + leaseSeconds * 1000),
        })
        .where(
          and(
            eq(syncCaptures.orgId, orgId),
            eq(syncCaptures.id, captureId),
            or(
              eq(syncCaptures.status, "CAPTURED"),
              eq(syncCaptures.status, "FAILED")
            ),
            or(
              isNull(syncCaptures.promotionLeaseExpiresAt),
              lt(syncCaptures.promotionLeaseExpiresAt, sql`now()`)
            )
          )
        )
        .returning()
      return row ?? null
    },

    /** Phase 3: captures stuck PROMOTING past their lease (recoverable, never auto-retried). */
    async listStalePromotingCaptures(
      orgId: string,
      limit: number,
      tx?: Tx
    ): Promise<SyncCapture[]> {
      return exec(tx)
        .select()
        .from(syncCaptures)
        .where(
          and(
            eq(syncCaptures.orgId, orgId),
            eq(syncCaptures.status, "PROMOTING"),
            lt(syncCaptures.promotionLeaseExpiresAt, sql`now()`)
          )
        )
        .orderBy(asc(syncCaptures.promotionStartedAt))
        .limit(limit)
    },

    /** Phase 3: capture counts per status (GET /sync/health). */
    async countCapturesByStatus(
      orgId: string,
      tx?: Tx
    ): Promise<Record<string, number>> {
      const rows = await exec(tx)
        .select({
          status: syncCaptures.status,
          total: sql<number>`count(*)::int`,
        })
        .from(syncCaptures)
        .where(eq(syncCaptures.orgId, orgId))
        .groupBy(syncCaptures.status)
      return Object.fromEntries(rows.map((r) => [r.status, r.total]))
    },

    /** Phase 3: PROMOTED captures, newest first (reconciliation cross-check). */
    async listPromotedCaptures(
      orgId: string,
      limit: number,
      tx?: Tx
    ): Promise<SyncCapture[]> {
      return exec(tx)
        .select()
        .from(syncCaptures)
        .where(
          and(
            eq(syncCaptures.orgId, orgId),
            eq(syncCaptures.status, "PROMOTED")
          )
        )
        .orderBy(desc(syncCaptures.updatedAt))
        .limit(limit)
    },

    // ── attachments (Phase 3) ────────────────────────────────────────

    async insertAttachment(
      values: Omit<NewSyncAttachment, "id" | "createdAt" | "updatedAt">,
      tx?: Tx
    ): Promise<SyncAttachment> {
      const [row] = await exec(tx)
        .insert(syncAttachments)
        .values(values)
        .returning()
      if (!row) throw new Error("sync_attachments insert returned no row")
      return row
    },

    /** Tenant-scoped by the server-chosen key: one tenant cannot confirm another's upload. */
    async findAttachmentByKey(
      orgId: string,
      key: string,
      tx?: Tx
    ): Promise<SyncAttachment | null> {
      const [row] = await exec(tx)
        .select()
        .from(syncAttachments)
        .where(
          and(
            eq(syncAttachments.orgId, orgId),
            eq(syncAttachments.key, key)
          )
        )
        .limit(1)
      return row ?? null
    },

    async updateAttachment(
      orgId: string,
      id: string,
      values: {
        status?: string
        parentEntity?: string | null
        parentEntityId?: string | null
        confirmedAt?: Date | null
      },
      tx?: Tx
    ): Promise<void> {
      await exec(tx)
        .update(syncAttachments)
        .set({ ...values, updatedAt: new Date() })
        .where(
          and(eq(syncAttachments.orgId, orgId), eq(syncAttachments.id, id))
        )
    },

    /** Presigned but never confirmed (orphaned uploads, surfaced by GET /sync/health). */
    async countUnconfirmedAttachments(orgId: string, tx?: Tx): Promise<number> {
      const [row] = await exec(tx)
        .select({ total: sql<number>`count(*)::int` })
        .from(syncAttachments)
        .where(
          and(
            eq(syncAttachments.orgId, orgId),
            eq(syncAttachments.status, "PRESIGNED")
          )
        )
      return row?.total ?? 0
    },

    // ── hash-chained audit log (Phase 3) ─────────────────────────────

    async latestAuditChainEntry(
      orgId: string,
      tx?: Tx
    ): Promise<SyncAuditChainEntry | null> {
      const [row] = await exec(tx)
        .select()
        .from(syncAuditChain)
        .where(eq(syncAuditChain.orgId, orgId))
        .orderBy(desc(syncAuditChain.seq))
        .limit(1)
      return row ?? null
    },

    async appendAuditChainEntry(
      values: Omit<NewSyncAuditChainEntry, "id" | "createdAt">,
      tx?: Tx
    ): Promise<SyncAuditChainEntry> {
      const [row] = await exec(tx)
        .insert(syncAuditChain)
        .values(values)
        .returning()
      if (!row) throw new Error("sync_audit_chain insert returned no row")
      return row
    },

    async countAuditChainEntries(orgId: string, tx?: Tx): Promise<number> {
      const [row] = await exec(tx)
        .select({ total: sql<number>`count(*)::int` })
        .from(syncAuditChain)
        .where(eq(syncAuditChain.orgId, orgId))
      return row?.total ?? 0
    },

    /** Whole chain, in seq order (verification reads at most a bounded window). */
    async listAuditChainEntries(
      orgId: string,
      limit: number,
      tx?: Tx
    ): Promise<SyncAuditChainEntry[]> {
      return exec(tx)
        .select()
        .from(syncAuditChain)
        .where(eq(syncAuditChain.orgId, orgId))
        .orderBy(asc(syncAuditChain.seq))
        .limit(limit)
    },

    // ── reconciliation runs (Phase 3) ────────────────────────────────

    async insertReconciliationRun(
      values: Omit<NewSyncReconciliationRun, "id">,
      tx?: Tx
    ): Promise<SyncReconciliationRun> {
      const [row] = await exec(tx)
        .insert(syncReconciliationRuns)
        .values(values)
        .returning()
      if (!row) throw new Error("sync_reconciliation_runs insert returned no row")
      return row
    },

    async updateReconciliationRun(
      orgId: string,
      id: string,
      values: {
        status?: string
        finishedAt?: Date | null
        findings?: Record<string, unknown>[]
        counts?: Record<string, number>
      },
      tx?: Tx
    ): Promise<void> {
      await exec(tx)
        .update(syncReconciliationRuns)
        .set(values)
        .where(
          and(
            eq(syncReconciliationRuns.orgId, orgId),
            eq(syncReconciliationRuns.id, id)
          )
        )
    },

    async latestReconciliationRun(
      orgId: string,
      tx?: Tx
    ): Promise<SyncReconciliationRun | null> {
      const [row] = await exec(tx)
        .select()
        .from(syncReconciliationRuns)
        .where(eq(syncReconciliationRuns.orgId, orgId))
        .orderBy(desc(syncReconciliationRuns.startedAt))
        .limit(1)
      return row ?? null
    },

    /** Phase 3: per-device last sync (GET /sync/health). */
    async listDevices(orgId: string, tx?: Tx): Promise<SyncState[]> {
      return exec(tx)
        .select()
        .from(syncState)
        .where(eq(syncState.orgId, orgId))
        .orderBy(desc(syncState.lastSyncAt))
        .limit(100)
    },

    /** Phase 3: captures by status, oldest first (reconciliation age checks). */
    async listCapturesByStatus(
      orgId: string,
      status: SyncCaptureStatus,
      limit: number,
      tx?: Tx
    ): Promise<SyncCapture[]> {
      return exec(tx)
        .select()
        .from(syncCaptures)
        .where(
          and(
            eq(syncCaptures.orgId, orgId),
            eq(syncCaptures.status, status)
          )
        )
        .orderBy(asc(syncCaptures.createdAt))
        .limit(limit)
    },

    /** Phase 2: captures still awaiting promotion, oldest first (for a promotion run / status counts). */
    async listPendingCaptures(
      orgId: string,
      limit: number,
      tx?: Tx
    ): Promise<SyncCapture[]> {
      return exec(tx)
        .select()
        .from(syncCaptures)
        .where(
          and(
            eq(syncCaptures.orgId, orgId),
            eq(syncCaptures.status, "CAPTURED")
          )
        )
        .orderBy(asc(syncCaptures.createdAt))
        .limit(limit)
    },

    /** Phase 2: change counts per entity (bootstrap progress UI). */
    async countChangesByEntity(
      orgId: string,
      tx?: Tx
    ): Promise<Record<string, number>> {
      const rows = await exec(tx)
        .select({
          entity: syncChangeLog.entity,
          total: sql<number>`count(*)::int`,
        })
        .from(syncChangeLog)
        .where(eq(syncChangeLog.orgId, orgId))
        .groupBy(syncChangeLog.entity)
      return Object.fromEntries(rows.map((r) => [r.entity, r.total]))
    },

    async updateCaptureStatus(
      orgId: string,
      captureId: string,
      status: SyncCaptureStatus,
      tx?: Tx
    ): Promise<void> {
      await exec(tx)
        .update(syncCaptures)
        .set({ status })
        .where(
          and(eq(syncCaptures.orgId, orgId), eq(syncCaptures.id, captureId))
        )
    },

    /** Server-side captures still awaiting promotion (the /sync/status pendingCount). */
    async countPendingCaptures(orgId: string, tx?: Tx): Promise<number> {
      const [row] = await exec(tx)
        .select({ total: sql<number>`count(*)::int` })
        .from(syncCaptures)
        .where(
          and(
            eq(syncCaptures.orgId, orgId),
            eq(syncCaptures.status, "CAPTURED")
          )
        )
      return row?.total ?? 0
    },

    // ── sync_state ───────────────────────────────────────────────────

    async getSyncState(
      orgId: string,
      userId: string,
      deviceId: string,
      tx?: Tx
    ): Promise<SyncState | null> {
      const [row] = await exec(tx)
        .select()
        .from(syncState)
        .where(
          and(
            eq(syncState.orgId, orgId),
            eq(syncState.userId, userId),
            eq(syncState.deviceId, deviceId)
          )
        )
        .limit(1)
      return row ?? null
    },

    async upsertSyncState(
      orgId: string,
      userId: string,
      deviceId: string,
      values: { lastCheckpoint: string | null; schemaVersion: number },
      tx?: Tx
    ): Promise<SyncState> {
      const [row] = await exec(tx)
        .insert(syncState)
        .values({
          orgId,
          userId,
          deviceId,
          lastCheckpoint: values.lastCheckpoint,
          lastSyncAt: new Date(),
          schemaVersion: values.schemaVersion,
        })
        .onConflictDoUpdate({
          target: [
            syncState.orgId,
            syncState.userId,
            syncState.deviceId,
          ],
          set: {
            lastCheckpoint: values.lastCheckpoint,
            lastSyncAt: new Date(),
            schemaVersion: values.schemaVersion,
          },
        })
        .returning()
      if (!row) throw new Error("sync_state upsert returned no row")
      return row
    },
  }
}

export type SyncRepository = ReturnType<typeof createSyncRepository>
