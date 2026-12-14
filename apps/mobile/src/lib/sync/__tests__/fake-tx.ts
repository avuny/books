import { getTableName } from 'drizzle-orm';

/**
 * Fake Drizzle tx/db for sync tests. Real SQLite cannot run in
 * vitest here (expo-sqlite is a native module), so the apply
 * functions are exercised against this recording stand-in: it
 * implements exactly the query-builder surface checkpoint.ts and
 * engine.ts use (insert().values().onConflictDoUpdate(),
 * delete().where(), select().from().where().limit()) and records
 * every call with the resolved table name, so tests can assert
 * which tables were written and with which values — without a
 * database.
 */
export interface RecordedCall {
  kind: 'insert' | 'upsert' | 'delete' | 'select';
  table: string;
  values?: Record<string, unknown>;
  set?: Record<string, unknown>;
}

export interface FakeQueryTarget {
  calls: RecordedCall[];
  insert: (table: unknown) => {
    values: (values: Record<string, unknown>) => {
      onConflictDoUpdate: (opts: {
        target: unknown;
        set: Record<string, unknown>;
      }) => Promise<void>;
    };
  };
  delete: (table: unknown) => {
    where: (cond: unknown) => Promise<void>;
  };
  select: (fields: Record<string, unknown>) => {
    from: (table: unknown) => {
      where: (cond: unknown) => {
        limit: (n: number) => Promise<Record<string, unknown>[]>;
      };
      // #1457: `getOutboxCounts` in @avuny/sync counts the queue with
      // `select({...}).from(outbox).groupBy(outbox.status)`, so the fake has to answer for it.
      groupBy: (...cols: unknown[]) => Promise<Record<string, unknown>[]>;
    };
  };
}

export function createFakeQueryTarget(
  selectRows: () => Record<string, unknown>[],
): FakeQueryTarget {
  const calls: RecordedCall[] = [];
  const target: FakeQueryTarget = {
    calls,
    insert: (table: unknown) => ({
      values: (values: Record<string, unknown>) => {
        calls.push({
          kind: 'insert',
          table: getTableName(table as never),
          values,
        });
        return {
          onConflictDoUpdate: (opts: {
            target: unknown;
            set: Record<string, unknown>;
          }) => {
            calls.push({
              kind: 'upsert',
              table: getTableName(table as never),
              set: opts.set,
            });
            return Promise.resolve();
          },
        };
      },
    }),
    delete: (table: unknown) => {
      const record = () => {
        calls.push({ kind: 'delete', table: getTableName(table as never) });
      };
      // Mirror drizzle: the builder executes when awaited, with or
      // without .where() (a bare delete wipes the table).
      return {
        where: () => {
          record();
          return Promise.resolve();
        },
        then: (resolve: (v: unknown) => void) => {
          record();
          resolve(undefined);
        },
      };
    },
    select: (fields: Record<string, unknown>) => ({
      from: (table: unknown) => {
        const record = () => {
          calls.push({
            kind: 'select',
            table: getTableName(table as never),
            values: fields,
          });
          return selectRows();
        };
        return {
          where: () => ({
            limit: () => Promise.resolve(record()),
          }),
          groupBy: (..._cols: unknown[]) => Promise.resolve(record()),
        };
      },
    }),
  };
  return target;
}

/** Fake tx: the same query surface, usable as a transaction tx. */
export function createFakeTx(selectRows: () => Record<string, unknown>[] = () => []): {
  tx: FakeQueryTarget;
  calls: RecordedCall[];
} {
  const tx = createFakeQueryTarget(selectRows);
  return { tx, calls: tx.calls };
}

/** Fake db: transaction() invokes the callback with the fake tx. */
export function createFakeDb(tx: FakeQueryTarget): {
  db: FakeQueryTarget & { transaction: (cb: (tx: unknown) => unknown) => Promise<unknown> };
  transactionCalls: number[];
} {
  const transactionCalls: number[] = [];
  const db = {
    ...tx,
    transaction: async (cb: (tx: unknown) => unknown) => {
      transactionCalls.push(1);
      return cb(tx);
    },
  };
  return { db, transactionCalls };
}
