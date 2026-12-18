import { describe, expect, it, vi } from 'vitest';
import { getTableName } from 'drizzle-orm';
import { SYNC_ENTITIES } from '@avuny/contracts/sync';
import { applyChange, serverSyncTables } from '../checkpoint';
import { offlineTables, schema } from '../../db/schema';
import { createFakeTx } from './fake-tx';
import type { SyncChange } from '../types';

// checkpoint.ts loads the real db client (expo-sqlite, native) and
// the real sync API (which throws without EXPO_PUBLIC_API_URL) on
// import — mock both away; these tests drive applyChange with a
// fake tx and never touch a database.
vi.mock('../../db/client', () => ({
  getDb: () => undefined,
  // #1457: `../host` imports these from the same module, so the mock has to answer for them or the
  // module graph cannot load. Nothing here flips an engine or runs a migration.
  setActiveDbEngine: () => {},
  ensurePowerSyncMigration: async () => ({ verified: { ok: true } }),
}));
vi.mock('../../db/outbox', () => ({
  getOutboxCounts: async () => ({ pending: 0, failed: 0, total: 0 }),
}));
vi.mock('../../../api/sync', () => ({ syncApi: {} }));
// checkpoint.ts loads host.ts, which imports the real PowerSync port
// (powersync.ts) — and that imports the React Native SDK, whose ESM
// build uses extensionless relative imports Node/vitest cannot
// resolve. These tests drive applyChange with a fake tx and never
// touch PowerSync, so stub the port.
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

/**
 * PINNED contract (2026-12-01): the server change feed can emit
 * exactly these six entities — SYNC_ENTITIES in
 * packages/contracts/src/sync/constants.ts, carried by
 * toSyncChangeDto. If the server adds an entity, THIS test fails
 * first: extend the apply mapping + the mirrored field set, then
 * update the pinned list deliberately. Never "fix" it by deleting
 * an entry.
 */
const PINNED_SYNC_ENTITIES = [
  'customer_payment',
  'item',
  'party',
  'sales_invoice',
  'sales_order',
  'stock_movement',
] as const;

const ENTITY_TABLE: Record<string, string> = {
  customer_payment: 'customer_payments',
  item: 'items',
  item_categories: 'item_categories',
  party: 'parties',
  sales_invoice: 'sales_invoices',
  sales_order: 'sales_orders',
  stock_movement: 'stock_movements',
  unit_collections: 'unit_collections',
  units: 'units',
  warehouse_locations: 'warehouse_locations',
  warehouses: 'warehouses',
};

describe('sync contract: server feed ↔ client apply', () => {
  it('pins the entity set the server can emit', () => {
    expect([...SYNC_ENTITIES].sort()).toEqual([...PINNED_SYNC_ENTITIES].sort());
  });

  it('applyChange handles every contract entity (upsert + delete)', async () => {
    for (const entity of SYNC_ENTITIES) {
      const table = ENTITY_TABLE[entity];
      const { tx, calls } = createFakeTx();
      await applyChange(
        tx as never,
        {
          entity,
          id: `${entity}-1`,
          op: 'upsert',
          data: { name: 'x', displayName: 'x', status: 'DRAFT', type: 'sale' },
          version: 1,
          changeId: 1,
        } as SyncChange,
        'org-1',
        NOW,
      );
      expect(
        calls.some((c) => c.kind === 'insert' && c.table === table),
        `upsert for ${entity} should write ${table}`,
      ).toBe(true);
      calls.length = 0;
      await applyChange(
        tx as never,
        { entity, id: `${entity}-1`, op: 'delete', version: 2, changeId: 2 } as SyncChange,
        'org-1',
        NOW,
      );
      expect(
        calls.some((c) => c.kind === 'delete' && c.table === table),
        `delete for ${entity} should drop ${table}`,
      ).toBe(true);
    }
  });

  it('dormant reference entities apply too — but the server does NOT emit them yet', async () => {
    // item_categories / units / unit_collections / warehouses /
    // warehouse_locations have tables + an apply mapping, but no
    // server writer puts them in change_log and SYNC_ENTITIES does
    // not list them. The mapping is dormant until the server adds
    // them to the contract (the pinned test above fails first).
    const dormant = [
      'item_categories',
      'units',
      'unit_collections',
      'warehouses',
      'warehouse_locations',
    ] as const;
    for (const entity of dormant) {
      expect(
        (SYNC_ENTITIES as readonly string[]).includes(entity),
        `${entity} must not be claimed as emitted until the server contract lists it`,
      ).toBe(false);
      const { tx, calls } = createFakeTx();
      await applyChange(
        tx as never,
        {
          entity,
          id: `${entity}-1`,
          op: 'upsert',
          data: { name: 'x' },
          version: 1,
          changeId: 1,
        } as SyncChange,
        'org-1',
        NOW,
      );
      expect(calls.some((c) => c.table === ENTITY_TABLE[entity])).toBe(true);
    }
  });

  it('every offlineTables entry has a real table (purchase_orders regression)', () => {
    // offlineTables holds SQL table names; schema's keys are the
    // camelCase JS names — compare via getTableName.
    const schemaTables: Set<string> = new Set(
      Object.values(schema).map((t) => getTableName(t as never)),
    );
    for (const table of offlineTables) {
      expect(
        schemaTables.has(table),
        `offlineTables lists '${table}' but schema.ts defines no such table`,
      ).toBe(true);
    }
    expect((offlineTables as readonly string[]).includes('purchase_orders')).toBe(
      false,
    );
  });

  it('every table the bootstrap wipes is a listed offline table', () => {
    for (const table of serverSyncTables) {
      expect((offlineTables as readonly string[]).includes(getTableName(table as never))).toBe(
        true,
      );
    }
  });
});
