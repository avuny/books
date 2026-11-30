import { drizzle } from "drizzle-orm/neon-http";
import { drizzle as drizzlePool } from "drizzle-orm/neon-serverless";
import { neon, neonConfig, Pool } from "@neondatabase/serverless";
import * as schema from "./schema/index.js";
/**
 * Host of the local Neon HTTP proxy (apps/server/docker-compose.test.yml). `*.localtest.me`
 * resolves to 127.0.0.1 through public DNS, so a URL with this host reaches a plain local
 * Postgres through the same driver production uses. Any other host is left untouched.
 */
export const LOCAL_NEON_PROXY_HOST = "db.localtest.me";
const LOCAL_NEON_PROXY_PORT = 4444;
/**
 * Optional: port of a local WebSocket proxy (wsproxy, see apps/server/docker-compose.test.yml). When
 * `LOCAL_NEON_WS_PORT` is set, `db.transaction` runs on a real connection (BEGIN, COMMIT, ROLLBACK, row
 * locks) against the local test database, the same runner production uses. Unset keeps the old
 * pass-through behaviour.
 */
const localWsPort = () => {
    const raw = typeof process !== "undefined" ? process.env?.LOCAL_NEON_WS_PORT : undefined;
    const port = raw ? Number(raw) : NaN;
    return Number.isInteger(port) && port > 0 ? port : undefined;
};
const isLocalNeonProxy = (connectionString) => {
    try {
        return new URL(connectionString).hostname === LOCAL_NEON_PROXY_HOST;
    }
    catch {
        return false;
    }
};
const configureLocalNeonProxy = () => {
    neonConfig.fetchEndpoint = (host) => host === LOCAL_NEON_PROXY_HOST
        ? `http://${host}:${LOCAL_NEON_PROXY_PORT}/sql`
        : `https://${host}/sql`;
    neonConfig.useSecureWebSocket = false;
    neonConfig.pipelineTLS = false;
    neonConfig.pipelineConnect = false;
    const wsPort = localWsPort();
    if (wsPort)
        neonConfig.wsProxy = (host) => `${host}:${wsPort}/v1`;
};
/**
 * Builds the real transaction runner: a short-lived Neon WebSocket pool per
 * transaction (BEGIN / COMMIT / ROLLBACK on one connection), closed afterwards.
 * A pool per call, never a shared one, because Workers forbid reusing I/O objects
 * across requests. Plain queries stay on the HTTP driver.
 */
export const createPoolTransactionRunner = (makePool, wrap = (pool) => drizzlePool(pool, { schema })) => async (run, config) => {
    const pool = makePool();
    try {
        const pooled = wrap(pool);
        return await pooled.transaction.call(pooled, run, config);
    }
    finally {
        await pool.end().catch(() => undefined);
    }
};
export const createDbClient = (connectionString) => {
    const local = isLocalNeonProxy(connectionString);
    if (local)
        configureLocalNeonProxy();
    const sql = neon(connectionString);
    const db = drizzle(sql, { schema });
    // drizzle-orm/neon-http has no transactions (HTTP queries are stateless).
    // Production: run db.transaction on a real WebSocket connection so a failure
    // rolls everything back. The local test proxy speaks HTTP only, so there the
    // callback runs on the same client with no BEGIN/COMMIT (see docs/TESTING.md).
    const realLocalTx = local && localWsPort() !== undefined;
    db.transaction = (local && !realLocalTx
        ? async (run) => run(db)
        : createPoolTransactionRunner(() => new Pool({ connectionString })));
    return db;
};
