import { beforeEach, describe, expect, it, vi } from 'vitest';
import { configureSync, resetSyncHost } from '../host.js';
import { drainOutbox } from '../mutations.js';
import { attachmentUploads, syncState } from '../schema.js';
import type { MutationResult } from '../types.js';

/**
 * #623 slice 2 — client half of queued-write revalidation.
 * The server re-validates each entry on replay (sync module
 * specs); these tests pin what the client does with each
 * per-entry answer: applied/duplicate leave the outbox,
 * conflict/failed stay visible with the server reason and stop
 * the flush, transient keeps everything pending, a missing
 * per-entry result is transient, and a 72h-expired payment
 * capture is failed locally and never sent. Nothing is ever
 * silently discarded.
 *
 * The fake db records delete/update calls in order (the where
 * condition is an opaque drizzle expression, so entries are
 * identified by call order + the recorded set values).
 */
interface Row {
  id: string;
  entity: string;
  entityId: string;
  op: string;
  patch: string;
  baseVersion: number | null;
  schemaVersion: number;
  status: string;
  error: string | null;
  attempts: number;
  seq: number;
}

function row(id: string, extra: Partial<Row> = {}): Row {
  return {
    id,
    entity: 'invoice',
    entityId: `entity-${id}`,
    op: 'create',
    patch: JSON.stringify({ total: 10 }),
    baseVersion: null,
    schemaVersion: 1,
    status: 'pending',
    error: null,
    attempts: 0,
    seq: Number(id.replace(/\D/g, '')) || 1,
    ...extra,
  };
}

const holder = vi.hoisted(() => ({
  rows: [] as Row[],
  deletes: 0,
  updates: [] as Record<string, unknown>[],
  postCalls: [] as unknown[][],
  postImpl: null as null | (() => Promise<unknown>),
}));

function fakeDb() {
  return {
    select: () => ({
      from: () => ({
        where: () => ({
          orderBy: async () =>
            [...holder.rows].sort((a, b) => a.seq - b.seq),
        }),
      }),
    }),
    delete: () => ({
      where: async () => {
        holder.deletes += 1;
      },
    }),
    update: () => ({
      set: (values: Record<string, unknown>) => ({
        where: () => {
          holder.updates.push(values);
          return {
            returning: async () => [{ attempts: 1 }],
            then: (resolve: (v: unknown) => void) => resolve(undefined),
          };
        },
      }),
    }),
  };
}

function results(...entries: MutationResult[]) {
  return async () => ({ results: entries });
}

beforeEach(() => {
  resetSyncHost();
  holder.rows = [];
  holder.deletes = 0;
  holder.updates = [];
  holder.postCalls = [];
  holder.postImpl = null;
  configureSync({
    getDb: () => fakeDb() as never,
    api: {
      postMutations: async (batch: unknown[], orgId: string) => {
        holder.postCalls.push([batch, orgId]);
        if (!holder.postImpl) throw new Error('no postImpl set');
        return holder.postImpl();
      },
    } as never,
    newId: () => 'test-id',
    tables: { syncState, attachmentUploads },
    powerSync: {
      getToken: async () => null,
      connect: async () => ({ connected: false, reason: 'not-configured' }),
      disconnect: async () => undefined,
      isInitialized: () => false,
      subscribeStatus: () => () => undefined,
      status: () => ({ connected: false, connecting: false }),
    },
    setActiveDbEngine: () => undefined,
    ensurePowerSyncMigration: async () => undefined,
  });
});

describe('drainOutbox (#623 slice 2)', () => {
  it('applied entries leave the outbox, in seq order', async () => {
    holder.rows = [row('m2'), row('m1')];
    holder.postImpl = results(
      { id: 'm1', status: 'applied' },
      { id: 'm2', status: 'applied' },
    );
    const result = await drainOutbox('org-1');
    expect(result).toEqual({
      drained: 2,
      applied: 2,
      duplicates: 0,
      failed: 0,
      stoppedOn: 'none',
    });
    expect(holder.deletes).toBe(2);
    expect(holder.updates).toEqual([]);
    const batch = holder.postCalls[0]?.[0] as { id: string }[];
    expect(batch.map((m) => m.id)).toEqual(['m1', 'm2']);
  });

  it('duplicate is removed and counted, not re-applied', async () => {
    holder.rows = [row('m1')];
    holder.postImpl = results({ id: 'm1', status: 'duplicate' });
    const result = await drainOutbox('org-1');
    expect(result.duplicates).toBe(1);
    expect(result.applied).toBe(0);
    expect(holder.deletes).toBe(1);
  });

  it('conflict marks failed with the server reason and stops the flush', async () => {
    holder.rows = [row('m1'), row('m2'), row('m3')];
    holder.postImpl = results(
      { id: 'm1', status: 'applied' },
      { id: 'm2', status: 'conflict', reason: 'version moved' },
      { id: 'm3', status: 'applied' },
    );
    const result = await drainOutbox('org-1');
    expect(result).toMatchObject({
      applied: 1,
      failed: 1,
      stoppedOn: 'conflict',
    });
    expect(holder.deletes).toBe(1);
    // Exactly one update: m2 failed visibly; m3 untouched/pending.
    expect(holder.updates).toEqual([
      { error: 'version moved', status: 'failed' },
    ]);
  });

  it('failed marks failed with reasonCode fallback and stops', async () => {
    holder.rows = [row('m1'), row('m2')];
    holder.postImpl = results(
      { id: 'm1', status: 'failed', reasonCode: 'PERMISSION_DENIED' },
      { id: 'm2', status: 'applied' },
    );
    const result = await drainOutbox('org-1');
    expect(result).toMatchObject({ failed: 1, stoppedOn: 'failed' });
    expect(holder.deletes).toBe(0);
    expect(holder.updates).toEqual([
      { error: 'PERMISSION_DENIED', status: 'failed' },
    ]);
  });

  it('transient throw keeps everything pending, nothing marked failed', async () => {
    holder.rows = [row('m1'), row('m2')];
    holder.postImpl = async () => {
      throw new Error('offline');
    };
    const result = await drainOutbox('org-1');
    expect(result.stoppedOn).toBe('transient');
    expect(result.applied).toBe(0);
    expect(result.failed).toBe(0);
    expect(holder.deletes).toBe(0);
    // One attempts increment (on the head entry), no failed marks.
    expect(holder.updates).toHaveLength(1);
    expect(holder.updates[0]).not.toMatchObject({ status: 'failed' });
  });

  it('missing per-entry result is a transient stop, entry stays pending', async () => {
    holder.rows = [row('m1'), row('m2')];
    holder.postImpl = results({ id: 'm1', status: 'applied' });
    const result = await drainOutbox('org-1');
    expect(result).toMatchObject({ applied: 1, stoppedOn: 'transient' });
    expect(holder.deletes).toBe(1);
    expect(holder.updates).toEqual([]);
  });

  it('72h-expired payment capture fails locally and is never sent', async () => {
    const capturedAt = new Date(Date.now() - 73 * 60 * 60 * 1000).toISOString();
    holder.rows = [
      row('m1', {
        entity: 'customer_payment',
        patch: JSON.stringify({ capturedAt }),
      }),
    ];
    const result = await drainOutbox('org-1');
    expect(result).toMatchObject({ failed: 1, stoppedOn: 'none' });
    expect(holder.postCalls).toEqual([]);
    expect(holder.deletes).toBe(0);
    expect(holder.updates).toHaveLength(1);
    expect(String(holder.updates[0]?.error)).toContain('SYNC_PAYMENT_EXPIRED');
    expect(holder.updates[0]?.status).toBe('failed');
  });

  it('empty outbox drains nothing and never calls the server', async () => {
    const result = await drainOutbox('org-1');
    expect(result).toEqual({
      drained: 0,
      applied: 0,
      duplicates: 0,
      failed: 0,
      stoppedOn: 'none',
    });
    expect(holder.postCalls).toEqual([]);
  });
});
