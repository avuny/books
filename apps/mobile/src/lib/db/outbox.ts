import { asc, eq, sql } from 'drizzle-orm';
import { getDb } from './client';
import { outbox } from './schema';
import { newId } from '../ids';
import type { SyncMutation } from '../sync/types';

/**
 * Durable outbox — Drizzle ORM, not raw SQL.
 * The local change AND its outbox entry are written in ONE
 * local Drizzle transaction — otherwise you get an edit that
 * will never sync, or an outbox entry for a rolled-back change.
 * Entry leaves the outbox only on server acknowledgement, never on send.
 *
 * Use this helper for the outbox row itself. Callers that also
 * write a local record must use db.transaction() and insert
 * both rows inside it — see OFFLINE-SYNC-PLAN.md. Phase 1 adds
 * `enqueueWithLocalRecord` for exactly that: pass the local write
 * as a callback and it runs in the same transaction as the enqueue.
 */
export async function enqueueMutation(mutation: Omit<SyncMutation, 'id'>): Promise<SyncMutation> {
  const entry: SyncMutation = { ...mutation, id: newId() };
  const db = getDb();
  await db.insert(outbox).values({
    attempts: 0,
    baseVersion: entry.baseVersion,
    entity: entry.entity,
    entityId: entry.entityId,
    error: null,
    id: entry.id,
    op: entry.op,
    patch: JSON.stringify(entry.patch),
    schemaVersion: entry.schemaVersion,
    status: 'pending',
  });
  return entry;
}

/** The transaction object drizzle passes to a `db.transaction()` callback. */
export type LocalTx = Parameters<Parameters<ReturnType<typeof getDb>['transaction']>[0]>[0];

/**
 * Write a local record AND its outbox entry in one local transaction.
 * Returns the local write's result plus the outbox entry. If either
 * fails, both roll back — no edit that will never sync, no outbox
 * entry for a rolled-back change.
 */
export async function enqueueWithLocalRecord<T>(
  mutation: Omit<SyncMutation, 'id'>,
  writeLocal: (tx: LocalTx) => Promise<T>,
): Promise<{ entry: SyncMutation; local: T }> {
  const entry: SyncMutation = { ...mutation, id: newId() };
  const db = getDb();
  const local = await db.transaction(async (tx) => {
    const result = await writeLocal(tx);
    await tx.insert(outbox).values({
      attempts: 0,
      baseVersion: entry.baseVersion,
      entity: entry.entity,
      entityId: entry.entityId,
      error: null,
      id: entry.id,
      op: entry.op,
      patch: JSON.stringify(entry.patch),
      schemaVersion: entry.schemaVersion,
      status: 'pending',
    });
    return result;
  });
  return { entry, local };
}

export async function listPendingMutations(): Promise<SyncMutation[]> {
  const db = getDb();
  const rows = await db
    .select()
    .from(outbox)
    .where(eq(outbox.status, 'pending'))
    .orderBy(asc(outbox.seq));
  return rows.map((row) => ({
    baseVersion: row.baseVersion ?? undefined,
    clientTimestamp: undefined,
    deviceId: undefined,
    entity: row.entity,
    entityId: row.entityId,
    id: row.id,
    op: row.op as SyncMutation['op'],
    patch: JSON.parse(row.patch) as Record<string, unknown>,
    schemaVersion: row.schemaVersion,
  }));
}

export async function listFailedMutations(): Promise<
  (SyncMutation & { error: string | null; attempts: number })[]
> {
  const db = getDb();
  const rows = await db
    .select()
    .from(outbox)
    .where(eq(outbox.status, 'failed'))
    .orderBy(asc(outbox.seq));
  return rows.map((row) => ({
    attempts: row.attempts,
    baseVersion: row.baseVersion ?? undefined,
    entity: row.entity,
    entityId: row.entityId,
    error: row.error,
    id: row.id,
    op: row.op as SyncMutation['op'],
    patch: JSON.parse(row.patch) as Record<string, unknown>,
    schemaVersion: row.schemaVersion,
  }));
}

export async function getOutboxCounts(): Promise<{
  pending: number;
  failed: number;
  total: number;
}> {
  const db = getDb();
  const rows = await db
    .select({ status: outbox.status, total: sql<number>`count(*)` })
    .from(outbox)
    .groupBy(outbox.status);
  const byStatus = new Map(rows.map((r) => [r.status, r.total]));
  const pending = byStatus.get('pending') ?? 0;
  const failed = byStatus.get('failed') ?? 0;
  return { pending, failed, total: pending + failed };
}

export async function markMutationApplied(id: string) {
  await getDb().delete(outbox).where(eq(outbox.id, id));
}

export async function markMutationFailed(id: string, error: string) {
  await getDb()
    .update(outbox)
    .set({ error, status: 'failed' })
    .where(eq(outbox.id, id));
}

/** One more failed attempt, with backoff. Transient errors never mark an entry failed — they just wait longer. */
export async function incrementAttempts(id: string): Promise<number> {
  const db = getDb();
  const [row] = await db
    .update(outbox)
    .set({ attempts: sql`${outbox.attempts} + 1` })
    .where(eq(outbox.id, id))
    .returning({ attempts: outbox.attempts });
  return row?.attempts ?? 0;
}

/** Exponential backoff with jitter, capped at 5 minutes. */
export function backoffDelayMs(attempts: number): number {
  const base = Math.min(30_000 * 2 ** Math.max(0, attempts - 1), 300_000);
  return base / 2 + Math.random() * (base / 2);
}

/** Send a failed entry back through the queue (after the user fixes the cause). Keeps the SAME idempotency key. */
export async function retryMutation(id: string) {
  await getDb()
    .update(outbox)
    .set({ attempts: 0, error: null, status: 'pending' })
    .where(eq(outbox.id, id));
}
