import { getDb } from './client';
import { newId } from '../ids';
import type { SyncMutation } from '../lib/sync/types';

/**
 * Durable outbox. The local change AND its outbox entry are
 * written in ONE local transaction — otherwise you get an edit
 * that will never sync, or an outbox entry for a rolled-back change.
 * Entry leaves the outbox only on server acknowledgement, never on send.
 */
export function enqueueMutation(mutation: Omit<SyncMutation, 'id'>): SyncMutation {
  const entry: SyncMutation = { ...mutation, id: newId() };
  const db = getDb();
  db.runSync(
    'INSERT INTO outbox (id, entity, entity_id, op, patch, schema_version) VALUES (?, ?, ?, ?, ?, ?)',
    [
      entry.id,
      entry.entity,
      entry.entityId,
      entry.op,
      JSON.stringify(entry.patch),
      entry.schemaVersion,
    ],
  );
  return entry;
}

export function listPendingMutations(): SyncMutation[] {
  const db = getDb();
  const rows = db.getAllSync('SELECT * FROM outbox WHERE status = ? ORDER BY seq ASC', [
    'pending',
  ]) as Record<string, unknown>[];
  return rows.map((row) => ({
    baseVersion: row.base_version as number | undefined,
    entity: row.entity as string,
    entityId: row.entity_id as string,
    id: row.id as string,
    op: row.op as SyncMutation['op'],
    patch: JSON.parse(row.patch as string) as Record<string, unknown>,
    schemaVersion: row.schema_version as number,
  }));
}

export function markMutationApplied(id: string) {
  getDb().runSync('DELETE FROM outbox WHERE id = ?', [id]);
}

export function markMutationFailed(id: string, error: string) {
  getDb().runSync('UPDATE outbox SET status = ?, error = ? WHERE id = ?', [
    'failed',
    error,
    id,
  ]);
}
