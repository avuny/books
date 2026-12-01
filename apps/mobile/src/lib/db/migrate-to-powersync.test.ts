import { describe, expect, it, vi } from 'vitest';
import {
  attachmentUploads,
  customerPayments,
  outbox,
  salesInvoices,
  salesOrders,
  stockMovements,
  syncState,
} from './schema';
import {
  completePowerSyncMigration,
  CutoverBlockedError,
  migrateToPowerSync,
  verifyMigration,
  type ExpoDrizzleDb,
  type PowerSyncDrizzleDb,
} from './migrate-to-powersync';

/**
 * Minimal in-memory stand-in for a Drizzle SQLite database. It
 * implements exactly the call chain the migration uses —
 * select().from(table)[.orderBy()], insert(table).values(rows)
 * .onConflictDoNothing(), transaction(cb) — and nothing else.
 * Rows are stored per table object, in insertion order. Conflicts
 * are resolved the way the real tables do: same `id`, same `seq`
 * (outbox), or same (tenantId, userId, deviceId) (syncState).
 */
type Row = Record<string, unknown>;

function conflicts(a: Row, b: Row): boolean {
  if (a['id'] !== undefined && a['id'] === b['id']) return true;
  if (a['seq'] !== undefined && a['seq'] === b['seq']) return true;
  return (
    a['tenantId'] !== undefined &&
    a['tenantId'] === b['tenantId'] &&
    a['userId'] === b['userId'] &&
    a['deviceId'] === b['deviceId']
  );
}

class FakeDb {
  readonly tables = new Map<object, Row[]>();

  constructor(seed: [object, Row[]][] = []) {
    for (const [table, rows] of seed) {
      this.tables.set(
        table,
        rows.map((row) => ({ ...row })),
      );
    }
  }

  rowsOf(table: object): Row[] {
    return this.tables.get(table) ?? [];
  }

  select() {
    return {
      from: (table: object) => {
        const rows = [...this.rowsOf(table)];
        const result = Object.assign(Promise.resolve(rows), {
          orderBy: () =>
            Promise.resolve(
              [...rows].sort(
                (a, b) => ((a['seq'] as number) ?? 0) - ((b['seq'] as number) ?? 0),
              ),
            ),
        });
        return result;
      },
    };
  }

  insert(table: object) {
    return {
      values: (rows: Row[]) => ({
        onConflictDoNothing: async () => {
          const existing = this.rowsOf(table);
          for (const row of rows) {
            if (!existing.some((other) => conflicts(other, row))) {
              existing.push({ ...row });
            }
          }
          this.tables.set(table, existing);
        },
      }),
    };
  }

  async transaction<T>(cb: (tx: FakeDb) => Promise<T>): Promise<T> {
    return cb(this);
  }
}

const asExpo = (db: FakeDb) => db as unknown as ExpoDrizzleDb;
const asPowerSync = (db: FakeDb) => db as unknown as PowerSyncDrizzleDb;

function seedSource(): FakeDb {
  return new FakeDb([
    [
      outbox,
      [
        { seq: 3, id: 'mut-3', entity: 'sales_order', entityId: 'so-3', op: 'create', patch: '{}', baseVersion: null, schemaVersion: 1, attempts: 0, status: 'pending', error: null },
        { seq: 1, id: 'mut-1', entity: 'sales_order', entityId: 'so-1', op: 'create', patch: '{}', baseVersion: null, schemaVersion: 1, attempts: 0, status: 'pending', error: null },
        { seq: 2, id: 'mut-2', entity: 'sales_invoice', entityId: 'si-2', op: 'create', patch: '{}', baseVersion: null, schemaVersion: 1, attempts: 1, status: 'pending', error: 'timeout' },
      ],
    ],
    [
      syncState,
      [
        { tenantId: 'org-1', userId: 'user-1', deviceId: 'dev-1', lastCheckpoint: '42', lastSyncAt: '2026-12-01T10:00:00Z', schemaVersion: 1 },
      ],
    ],
    [
      salesOrders,
      [
        { id: 'so-pending', tenantId: 'org-1', number: 'SO-1', partyId: 'p-1', status: 'DRAFT', totalAmount: '100', version: 1, syncStatus: 'pending', lastSyncedAt: null },
        { id: 'so-synced', tenantId: 'org-1', number: 'SO-2', partyId: 'p-1', status: 'CONFIRMED', totalAmount: '50', version: 3, syncStatus: 'synced', lastSyncedAt: '2026-12-01T09:00:00Z' },
      ],
    ],
    [
      salesInvoices,
      [
        { id: 'si-pending', tenantId: 'org-1', number: 'INV-1', partyId: 'p-1', salesOrderId: 'so-1', status: 'DRAFT', totalAmount: '100', version: 1, syncStatus: 'pending', lastSyncedAt: null },
      ],
    ],
    [
      customerPayments,
      [
        { id: 'cp-pending', tenantId: 'org-1', number: 'PAY-1', partyId: 'p-1', salesInvoiceId: 'si-1', method: 'cash', amountMinor: '10000', status: 'PENDING', expiresAt: '2026-12-04T10:00:00Z', version: 1, syncStatus: 'pending', lastSyncedAt: null },
      ],
    ],
    [
      stockMovements,
      [
        { id: 'sm-pending', tenantId: 'org-1', type: 'sale', sourceType: 'sales_order', sourceId: 'so-1', status: 'CAPTURED', version: 1, syncStatus: 'pending', lastSyncedAt: null },
        { id: 'sm-synced', tenantId: 'org-1', type: 'sale', sourceType: 'sales_order', sourceId: 'so-2', status: 'POSTED', version: 2, syncStatus: 'synced', lastSyncedAt: '2026-12-01T09:00:00Z' },
      ],
    ],
    [
      attachmentUploads,
      [
        { id: 'att-1', tenantId: 'org-1', localUri: 'file:///docs/r1.jpg', fileName: 'r1.jpg', contentType: 'image/jpeg', sizeBytes: 1234, key: '', attachmentId: null, parentEntity: 'sales_invoice', parentEntityId: 'si-1', status: 'queued', attempts: 0, error: null, createdAt: '2026-12-01T10:00:00Z', updatedAt: '2026-12-01T10:00:00Z' },
      ],
    ],
  ]);
}

describe('migrateToPowerSync (Phase 1d)', () => {
  it('preserves outbox row count and seq order', async () => {
    const source = seedSource();
    const target = new FakeDb();
    const report = await migrateToPowerSync({
      sourceDb: asExpo(source),
      targetDb: asPowerSync(target),
    });
    expect(report.copied.outbox).toBe(3);
    expect(report.verified.ok).toBe(true);
    expect(report.verified.outbox.seqOrderPreserved).toBe(true);
    expect(target.rowsOf(outbox).map((row) => row['seq'])).toEqual([1, 2, 3]);
    expect(target.rowsOf(outbox).map((row) => row['id'])).toEqual([
      'mut-1',
      'mut-2',
      'mut-3',
    ]);
    // Attempts / error survive the copy.
    expect(target.rowsOf(outbox)[1]).toMatchObject({ attempts: 1, error: 'timeout' });
  });

  it('copies syncState and the attachment queue', async () => {
    const source = seedSource();
    const target = new FakeDb();
    const report = await migrateToPowerSync({
      sourceDb: asExpo(source),
      targetDb: asPowerSync(target),
    });
    expect(report.copied.syncState).toBe(1);
    expect(report.copied.attachmentUploads).toBe(1);
    expect(target.rowsOf(syncState)).toEqual(source.rowsOf(syncState));
    expect(target.rowsOf(attachmentUploads)[0]).toMatchObject({
      id: 'att-1',
      status: 'queued',
    });
  });

  it('copies pending captures only — synced rows stay behind for PowerSync to re-sync', async () => {
    const source = seedSource();
    const target = new FakeDb();
    await migrateToPowerSync({
      sourceDb: asExpo(source),
      targetDb: asPowerSync(target),
    });
    expect(target.rowsOf(salesOrders).map((row) => row['id'])).toEqual(['so-pending']);
    expect(target.rowsOf(salesInvoices).map((row) => row['id'])).toEqual(['si-pending']);
    expect(target.rowsOf(customerPayments).map((row) => row['id'])).toEqual(['cp-pending']);
    expect(target.rowsOf(stockMovements).map((row) => row['id'])).toEqual(['sm-pending']);
  });

  it('leaves the source file untouched', async () => {
    const source = seedSource();
    const before = JSON.stringify(
      [...source.tables.values()].map((rows) => rows),
    );
    const target = new FakeDb();
    await migrateToPowerSync({
      sourceDb: asExpo(source),
      targetDb: asPowerSync(target),
    });
    expect(
      JSON.stringify([...source.tables.values()].map((rows) => rows)),
    ).toBe(before);
  });

  it('is re-runnable: a second run copies nothing and reports alreadyMigrated', async () => {
    const source = seedSource();
    const target = new FakeDb();
    const first = await migrateToPowerSync({
      sourceDb: asExpo(source),
      targetDb: asPowerSync(target),
    });
    expect(first.alreadyMigrated).toBe(false);
    const second = await migrateToPowerSync({
      sourceDb: asExpo(source),
      targetDb: asPowerSync(target),
    });
    expect(second.alreadyMigrated).toBe(true);
    expect(second.copied.outbox).toBe(0);
    expect(target.rowsOf(outbox)).toHaveLength(3);
    expect(second.verified.ok).toBe(true);
  });

  it('calls onMigrated after a verified copy', async () => {
    const onMigrated = vi.fn();
    await migrateToPowerSync({
      sourceDb: asExpo(seedSource()),
      targetDb: asPowerSync(new FakeDb()),
      onMigrated,
    });
    expect(onMigrated).toHaveBeenCalledTimes(1);
  });

  it('verifyMigration fails when a copied row goes missing from the target', async () => {
    const source = seedSource();
    const target = new FakeDb();
    await migrateToPowerSync({
      sourceDb: asExpo(source),
      targetDb: asPowerSync(target),
    });
    // Simulate a lost row (e.g. target table truncated after copy).
    target.tables.set(
      outbox,
      target.rowsOf(outbox).filter((row) => row['seq'] !== 2),
    );
    const report = await verifyMigration({
      sourceDb: asExpo(source),
      targetDb: asPowerSync(target),
    });
    expect(report.ok).toBe(false);
    expect(report.outbox.idsMatch).toBe(false);
    // A re-run heals the gap (the missing row is re-copied) instead
    // of duplicating anything.
    const healed = await migrateToPowerSync({
      sourceDb: asExpo(source),
      targetDb: asPowerSync(target),
    });
    expect(healed.verified.ok).toBe(true);
    expect(target.rowsOf(outbox)).toHaveLength(3);
  });
});

describe('completePowerSyncMigration (cutover guard)', () => {
  it('refuses to delete the old file while the outbox is non-empty', async () => {
    const source = seedSource();
    const target = new FakeDb();
    await migrateToPowerSync({
      sourceDb: asExpo(source),
      targetDb: asPowerSync(target),
    });
    const deleteOldDb = vi.fn();
    await expect(
      completePowerSyncMigration({
        sourceDb: asExpo(source),
        targetDb: asPowerSync(target),
        deleteOldDb,
      }),
    ).rejects.toBeInstanceOf(CutoverBlockedError);
    expect(deleteOldDb).not.toHaveBeenCalled();
    // The old file still holds everything.
    expect(source.rowsOf(outbox)).toHaveLength(3);
  });

  it('deletes the old file once the outbox is drained', async () => {
    const source = seedSource();
    const target = new FakeDb();
    await migrateToPowerSync({
      sourceDb: asExpo(source),
      targetDb: asPowerSync(target),
    });
    // Simulate a drained outbox: every entry acknowledged.
    for (const row of target.rowsOf(outbox)) row['status'] = 'applied';
    const deleteOldDb = vi.fn();
    await expect(
      completePowerSyncMigration({
        sourceDb: asExpo(source),
        targetDb: asPowerSync(target),
        deleteOldDb,
      }),
    ).resolves.toEqual({ deletedOldDb: true });
    expect(deleteOldDb).toHaveBeenCalledTimes(1);
  });
});
