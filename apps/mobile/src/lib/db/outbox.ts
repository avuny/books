import { asc, eq } from 'drizzle-orm';
import { getDb } from './client';
import { outbox } from './schema';
import { newId } from '../ids';
import type { SyncMutation } from '../lib/sync/types';

/**
 * Durable outbox — Drizzle ORM, not raw SQL.
 * The local change AND its outbox entry are written in ONE
 * local Drizzle transaction — otherwise you get an edit that
 * will never sync, or an outbox entry for a rolled-back change.
 * Entry leaves the outbox only on server acknowledgement, never on send.
 *
 * Use this helper for the outbox row itself. Callers that also
 * write a local record must use db.transaction() and insert
 * both rows inside it — see OFFLINE-SYNC-PLAN.md.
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

export async function listPendingMutations(): Promise<SyncMutation[]> {
  const db = getDb();
  const rows = await db
    .select()
    .from(outbox)
    .where(eq(outbox.status, 'pending'))
    .orderBy(asc(outbox.seq));
  return rows.map((row) => ({
    baseVersion: row.baseVersion ?? undefined,
    entity: row.entity,
    entityId: row.entityId,
    id: row.id,
    op: row.op as SyncMutation['op'],
    patch: JSON.parse(row.patch) as Record<string, unknown>,
    schemaVersion: row.schemaVersion,
  }));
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
