import { describe, expect, it, vi, beforeEach } from 'vitest';
import { getTableName } from 'drizzle-orm';
import { createFakeDb, createFakeTx } from './fake-tx';
import { applyChange, pullSince, replaceLocalStore, serverSyncTables } from '../checkpoint';
import { CheckpointExpiredError, OutboxNotEmptyError } from '../checkpoint';
import type { SyncChange } from '../types';

const holder = vi.hoisted(() => ({
  db: null as unknown,
  outbox: { pending: 0, failed: 0, total: 0 },
  pullResponse: null as unknown,
}));

vi.mock('../../db/client', () => ({
  getDb: () => holder.db,
  // #1457: `../host` imports these from the same module, so the mock has to answer for them or the
  // module graph cannot load. Nothing here flips an engine or runs a migration.
  setActiveDbEngine: () => {},
  ensurePowerSyncMigration: async () => ({ verified: { ok: true } }),
}));
vi.mock('../../db/outbox', () => ({
  getOutboxCounts: async () => holder.outbox,
}));
vi.mock('../../../api/sync', () => ({
  syncApi: { pull: async () => holder.pullResponse },
}));
// pullSince is the @avuny/sync implementation (../checkpoint only
// re-exports it since #557), so its outbox counts come from the
// package's outbox module, not the app's ../../db/outbox mock above.
// Override just the counts; everything else stays the real module.
vi.mock('../../../../../../packages/sync/dist/outbox.js', async (importOriginal) => {
  const actual = (await importOriginal()) as Record<string, unknown>;
  return {
    ...actual,
    getOutboxCounts: async () => holder.outbox,
  };
});
// checkpoint.ts loads host.ts, which imports the real PowerSync port
// (powersync.ts) — and that imports the React Native SDK, whose ESM
// build uses extensionless relative imports Node/vitest cannot
// resolve. These tests drive applyChange/pullSince with a fake tx
// and never touch PowerSync, so stub the port.
vi.mock('../powersync', () => ({
  powerSyncPort: {
    getToken: async () => null,
    connect: async () => ({ connected: false, reason: 'not-configured' }),
    disconnect: async () => {},
    isInitialized: () => false,
    subscribeStatus: () => () => {},
    status: () => ({ connected: false, connecting: false }),
  },
}));

const NOW = '2026-12-01T10:00:00.000Z';
const TENANT = 'org-1';

function change(
  entity: string,
  id: string,
  data: Record<string, unknown>,
  version = 2,
): SyncChange {
  return { entity, id, op: 'upsert', data, version, changeId: 1 };
}

function upsertSet(calls: { kind: string; table: string; set?: Record<string, unknown> }[], table: string) {
  const call = calls.find((c) => c.kind === 'upsert' && c.table === table);
  expect(call).toBeDefined();
  return call!.set!;
}

function insertValues(calls: { kind: string; table: string; values?: Record<string, unknown> }[], table: string) {
  const call = calls.find((c) => c.kind === 'insert' && c.table === table);
  expect(call).toBeDefined();
  return call!.values!;
}

describe('applyChange full-field round-trip', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('sales_order: insert then update refreshes number/party/status/total', async () => {
    const { tx, calls } = createFakeTx();
    await applyChange(
      tx as never,
      change('sales_order', 'so-1', {
        number: 'SO-1',
        partyId: 'p-1',
        status: 'DRAFT',
        totalAmount: '100.00',
        updatedAt: '2026-12-01T09:00:00.000Z',
      }),
      TENANT,
      NOW,
    );
    expect(insertValues(calls, 'sales_orders')).toMatchObject({
      number: 'SO-1',
      partyId: 'p-1',
      status: 'DRAFT',
      totalAmount: '100.00',
    });
    calls.length = 0;
    await applyChange(
      tx as never,
      change('sales_order', 'so-1', {
        number: 'SO-2',
        partyId: 'p-2',
        status: 'CONFIRMED',
        totalAmount: '150.00',
        updatedAt: '2026-12-01T09:30:00.000Z',
      }),
      TENANT,
      NOW,
    );
    // Before Phase 3 the conflict-update refreshed only status/version.
    expect(upsertSet(calls, 'sales_orders')).toMatchObject({
      number: 'SO-2',
      partyId: 'p-2',
      status: 'CONFIRMED',
      totalAmount: '150.00',
      updatedAt: '2026-12-01T09:30:00.000Z',
    });
  });

  it('sales_invoice: update refreshes number/party/salesOrder/total; absent fields are kept, not nulled', async () => {
    const { tx, calls } = createFakeTx();
    await applyChange(
      tx as never,
      change('sales_invoice', 'inv-1', {
        number: 'INV-1',
        partyId: 'p-1',
        salesOrderId: 'so-1',
        status: 'DRAFT',
        total: '200.00',
      }),
      TENANT,
      NOW,
    );
    expect(insertValues(calls, 'sales_invoices')).toMatchObject({
      number: 'INV-1',
      totalAmount: '200.00',
    });
    calls.length = 0;
    // Capture-patch shape: no number/total (assigned at promotion).
    await applyChange(
      tx as never,
      change('sales_invoice', 'inv-1', {
        partyId: 'p-9',
        salesOrderId: 'so-1',
        status: 'CONFIRMED',
      }),
      TENANT,
      NOW,
    );
    const set = upsertSet(calls, 'sales_invoices');
    expect(set).toMatchObject({ partyId: 'p-9', status: 'CONFIRMED' });
    expect(set).not.toHaveProperty('number');
    expect(set).not.toHaveProperty('totalAmount');
  });

  it('customer_payment: update refreshes method/amountMinor/number/invoice; DTO amount is never written into amountMinor', async () => {
    const { tx, calls } = createFakeTx();
    await applyChange(
      tx as never,
      change('customer_payment', 'pay-1', {
        partyId: 'p-1',
        salesInvoiceId: 'inv-1',
        method: 'cash',
        amountMinor: '5000',
        status: 'PENDING',
      }),
      TENANT,
      NOW,
    );
    expect(insertValues(calls, 'customer_payments')).toMatchObject({
      method: 'cash',
      amountMinor: '5000',
    });
    calls.length = 0;
    // Promoted DTO shape: `amount` is a decimal string, not minor units.
    await applyChange(
      tx as never,
      change('customer_payment', 'pay-1', {
        number: 'PAY-1',
        partyId: 'p-1',
        method: 'bank_transfer',
        amount: '50.00',
        status: 'POSTED',
      }),
      TENANT,
      NOW,
    );
    const set = upsertSet(calls, 'customer_payments');
    expect(set).toMatchObject({
      number: 'PAY-1',
      method: 'bank_transfer',
      status: 'POSTED',
    });
    expect(set).not.toHaveProperty('amountMinor');
  });

  it('item: update refreshes sku/isActive/updatedAt; party: displayName maps to name', async () => {
    const { tx, calls } = createFakeTx();
    await applyChange(
      tx as never,
      change('item', 'it-1', {
        name: 'Widget',
        sku: 'W-1',
        isActive: true,
        updatedAt: '2026-12-01T08:00:00.000Z',
      }),
      TENANT,
      NOW,
    );
    expect(insertValues(calls, 'items')).toMatchObject({
      name: 'Widget',
      sku: 'W-1',
      isActive: 1,
    });
    calls.length = 0;
    await applyChange(
      tx as never,
      change('item', 'it-1', {
        name: 'Widget v2',
        sku: 'W-2',
        isActive: false,
        updatedAt: '2026-12-01T09:00:00.000Z',
      }),
      TENANT,
      NOW,
    );
    expect(upsertSet(calls, 'items')).toMatchObject({
      name: 'Widget v2',
      sku: 'W-2',
      isActive: 0,
    });
    calls.length = 0;
    // The party DTO has displayName, not name — the old apply read
    // data.name, which the server never sends.
    await applyChange(
      tx as never,
      change('party', 'pa-1', {
        displayName: 'Acme Corp',
        partyType: 'CUSTOMER',
        updatedAt: '2026-12-01T08:00:00.000Z',
      }),
      TENANT,
      NOW,
    );
    expect(insertValues(calls, 'parties')).toMatchObject({
      name: 'Acme Corp',
      partyType: 'CUSTOMER',
    });
  });

  it('stock_movement: update refreshes type/source/postedAt; lines are stored and replaced wholesale', async () => {
    const { tx, calls } = createFakeTx();
    await applyChange(
      tx as never,
      change('stock_movement', 'sm-1', {
        type: 'sale',
        sourceType: 'sales_invoice',
        sourceId: 'inv-1',
        postedAt: '2026-12-01T09:00:00.000Z',
        _captureStatus: 'CAPTURED',
        lines: [
          { itemId: 'it-1', quantity: '3', fromLocationId: 'loc-1', toLocationId: 'loc-2' },
          { id: 'line-9', lineNo: 2, itemId: 'it-2', quantity: '1', batchId: 'b-1', fromLocationId: 'loc-1', toLocationId: 'loc-2' },
        ],
      }),
      TENANT,
      NOW,
    );
    expect(insertValues(calls, 'stock_movements')).toMatchObject({
      type: 'sale',
      sourceType: 'sales_invoice',
      sourceId: 'inv-1',
      postedAt: '2026-12-01T09:00:00.000Z',
      status: 'CAPTURED',
    });
    const lineInserts = calls.filter(
      (c) => c.kind === 'insert' && c.table === 'stock_movement_lines',
    );
    expect(lineInserts).toHaveLength(2);
    expect(lineInserts[0]!.values).toMatchObject({
      movementId: 'sm-1',
      itemId: 'it-1',
      quantity: '3',
    });
    // Capture lines have no id: deterministic synthetic id.
    expect(lineInserts[0]!.values!.id).toBe('sm-1:0');
    expect(lineInserts[1]!.values!.id).toBe('line-9');
    calls.length = 0;
    // Update WITHOUT lines leaves existing lines alone.
    await applyChange(
      tx as never,
      change('stock_movement', 'sm-1', {
        type: 'sale_return',
        sourceType: 'sales_invoice',
        sourceId: 'inv-1',
        _captureStatus: 'PROMOTED',
      }),
      TENANT,
      NOW,
    );
    expect(upsertSet(calls, 'stock_movements')).toMatchObject({
      type: 'sale_return',
      status: 'PROMOTED',
    });
    expect(
      calls.filter((c) => c.table === 'stock_movement_lines'),
    ).toHaveLength(0);
    calls.length = 0;
    // Update WITH lines replaces them wholesale.
    await applyChange(
      tx as never,
      change('stock_movement', 'sm-1', {
        type: 'sale',
        lines: [{ itemId: 'it-3', quantity: '5' }],
      }),
      TENANT,
      NOW,
    );
    expect(
      calls.filter((c) => c.kind === 'delete' && c.table === 'stock_movement_lines'),
    ).toHaveLength(1);
    expect(
      calls.filter((c) => c.kind === 'insert' && c.table === 'stock_movement_lines'),
    ).toHaveLength(1);
  });

  it('delete drops the row (and a movement’s lines); re-insert after delete works', async () => {
    const { tx, calls } = createFakeTx();
    await applyChange(
      tx as never,
      { entity: 'stock_movement', id: 'sm-1', op: 'delete', version: 3, changeId: 2 },
      TENANT,
      NOW,
    );
    expect(
      calls.filter((c) => c.kind === 'delete').map((c) => c.table),
    ).toEqual(['stock_movement_lines', 'stock_movements']);
    calls.length = 0;
    await applyChange(
      tx as never,
      change('stock_movement', 'sm-1', { type: 'sale' }),
      TENANT,
      NOW,
    );
    expect(insertValues(calls, 'stock_movements')).toMatchObject({ type: 'sale' });
  });

  it('unknown entities are skipped, never crash the pull', async () => {
    const { tx, calls } = createFakeTx();
    await applyChange(
      tx as never,
      change('purchase_order', 'po-1', { number: 'PO-1' }),
      TENANT,
      NOW,
    );
    expect(calls).toHaveLength(0);
  });
});

describe('pullSince', () => {
  it('applies changes and advances the checkpoint in one transaction', async () => {
    const { tx, calls } = createFakeTx();
    const { db, transactionCalls } = createFakeDb(tx);
    holder.db = db;
    holder.outbox = { pending: 0, failed: 0, total: 0 };
    holder.pullResponse = {
      changes: [
        change('item', 'it-1', { name: 'Widget', sku: 'W-1', isActive: true }),
      ],
      checkpoint: '7',
      hasMore: false,
      syncWindowEnd: NOW,
    };
    const res = await pullSince('org-1', 'user-1', 'device-1');
    expect(res.checkpoint).toBe('7');
    expect(transactionCalls).toHaveLength(1);
    expect(insertValues(calls, 'items')).toMatchObject({ name: 'Widget' });
    expect(upsertSet(calls, 'sync_state')).toMatchObject({ lastCheckpoint: '7' });
  });

  it('refuses to pull while the outbox is non-empty', async () => {
    // #1457: the count comes from the package's own `getOutboxCounts`, which reads the injected
    // database, so the fixture has to answer there rather than through the app's outbox module.
    const { tx } = createFakeTx(() => [{ status: 'pending', total: 2 }]);
    const { db } = createFakeDb(tx);
    holder.db = db;
    holder.outbox = { pending: 2, failed: 0, total: 2 };
    await expect(pullSince('org-1', 'user-1', 'device-1')).rejects.toBeInstanceOf(
      OutboxNotEmptyError,
    );
  });

  it('maps a checkpoint_expired page to CheckpointExpiredError', async () => {
    const { tx } = createFakeTx();
    const { db } = createFakeDb(tx);
    holder.db = db;
    holder.outbox = { pending: 0, failed: 0, total: 0 };
    holder.pullResponse = { error: 'checkpoint_expired' };
    await expect(pullSince('org-1', 'user-1', 'device-1')).rejects.toBeInstanceOf(
      CheckpointExpiredError,
    );
  });
});

describe('replaceLocalStore (bootstrap)', () => {
  it('wipes synced server rows + lines and re-applies in ONE transaction, never touching outbox/captures/attachments', async () => {
    const { tx, calls } = createFakeTx();
    const { db, transactionCalls } = createFakeDb(tx);
    holder.db = db;
    await replaceLocalStore(
      [change('item', 'it-1', { name: 'Widget', sku: 'W-1', isActive: true })],
      '99',
      'org-1',
      'user-1',
      'device-1',
    );
    expect(transactionCalls).toHaveLength(1);
    const deletedTables = calls
      .filter((c) => c.kind === 'delete')
      .map((c) => c.table);
    // Every server table is wiped (synced rows only — the where
    // clause is eq(syncStatus, 'synced'); the fake records the
    // table, the clause is pinned by code review + this table set).
    for (const table of serverSyncTables) {
      expect(deletedTables).toContain(getTableName(table as never));
    }
    expect(deletedTables).toContain('stock_movement_lines');
    expect(deletedTables).not.toContain('outbox');
    expect(deletedTables).not.toContain('attachment_uploads');
    expect(deletedTables).not.toContain('sync_state');
    // Snapshot applied, checkpoint advanced, in the same transaction.
    expect(insertValues(calls, 'items')).toMatchObject({ name: 'Widget' });
    expect(upsertSet(calls, 'sync_state')).toMatchObject({ lastCheckpoint: '99' });
  });
});
