import type { PgDatabase, PgTransaction } from "drizzle-orm/pg-core";
import * as schema from "./schema/index.js";
/**
 * Database type backed by Neon's HTTP driver.
 *
 * Uses fetch() under the hood — no TCP sockets, no persistent connections.
 * Works identically in Cloudflare Workers, wrangler dev, and Node.js.
 *
 * The type uses PgDatabase (the common base) rather than NeonHttpDatabase
 * so that PgTransaction is also assignable to Database — this lets repo
 * functions accept both the root db and a transaction handle.
 */
export type Database = PgDatabase<any, typeof schema>;
export type Tx = PgTransaction<any, typeof schema, any>;
/**
 * Host of the local Neon HTTP proxy (apps/server/docker-compose.test.yml). `*.localtest.me`
 * resolves to 127.0.0.1 through public DNS, so a URL with this host reaches a plain local
 * Postgres through the same driver production uses. Any other host is left untouched.
 */
export declare const LOCAL_NEON_PROXY_HOST = "db.localtest.me";
/** Minimal shape of the pool used for transactions, so tests can inject a fake. */
export type TransactionPool = {
    end: () => Promise<void>;
};
type TxRunner = <T>(run: (tx: Database) => Promise<T>, config?: unknown) => Promise<T>;
/**
 * Builds the real transaction runner: a short-lived Neon WebSocket pool per
 * transaction (BEGIN / COMMIT / ROLLBACK on one connection), closed afterwards.
 * A pool per call, never a shared one, because Workers forbid reusing I/O objects
 * across requests. Plain queries stay on the HTTP driver.
 */
export declare const createPoolTransactionRunner: (makePool: () => TransactionPool, wrap?: (pool: TransactionPool) => Database) => TxRunner;
export declare const createDbClient: (connectionString: string) => Database;
export {};
//# sourceMappingURL=client.d.ts.map