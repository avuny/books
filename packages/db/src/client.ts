import { drizzle } from "drizzle-orm/neon-http"
import { drizzle as drizzlePool } from "drizzle-orm/neon-serverless"
import { neon, neonConfig, Pool } from "@neondatabase/serverless"
import type { PgDatabase, PgTransaction } from "drizzle-orm/pg-core"
import * as schema from "./schema/index.js"
import { dbTimingEnabled, timed } from "./timing.js"
import { withBoundedFetch } from "./connection-retry.js"
import {
  currentDbRequestBudgetMs,
  perCallCeilingMs,
  remainingDbBudgetMs,
} from "./deadline.js"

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
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Database = PgDatabase<any, typeof schema>

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Tx = PgTransaction<any, typeof schema, any>

/**
 * Host of the local Neon HTTP proxy (apps/server/docker-compose.test.yml). `*.localtest.me`
 * resolves to 127.0.0.1 through public DNS, so a URL with this host reaches a plain local
 * Postgres through the same driver production uses. Any other host is left untouched.
 */
export const LOCAL_NEON_PROXY_HOST = "db.localtest.me"
export const LOCAL_NEON_PROXY_PORT_DEFAULT = 4444

/**
 * Port of the local Neon HTTP proxy (#1437). Pinning it to 4444 made a second local database
 * unreachable: a second proxy/shim on another port (e.g. 4445) could never be addressed, so every
 * local connection landed on the database behind :4444. `LOCAL_NEON_PROXY_PORT` in the environment
 * names the proxy port for this process, so the console and the tenant app can each be pointed at
 * their own local database; unset or invalid keeps the 4444 default, so the existing
 * single-database setup is unchanged. The connection string's own port is deliberately not read:
 * in the dev/test URLs that port is Postgres itself (`:5432`), not the HTTP proxy in front of it,
 * and honouring it would send the fetch endpoint at Postgres.
 */
export const localNeonProxyPort = (raw?: string): number => {
  const port = raw ? Number(raw) : NaN
  return Number.isInteger(port) && port > 0 && port <= 65_535
    ? port
    : LOCAL_NEON_PROXY_PORT_DEFAULT
}

/**
 * Optional: port of a local WebSocket proxy (wsproxy, see apps/server/docker-compose.test.yml). When
 * `LOCAL_NEON_WS_PORT` is set, `db.transaction` runs on a real connection (BEGIN, COMMIT, ROLLBACK, row
 * locks) against the local test database, the same runner production uses. Unset keeps the old
 * pass-through behaviour.
 */
const localWsPort = (): number | undefined => {
  const raw =
    typeof process !== "undefined" ? process.env?.LOCAL_NEON_WS_PORT : undefined
  const port = raw ? Number(raw) : NaN
  return Number.isInteger(port) && port > 0 ? port : undefined
}

/**
 * Ceiling on one database round trip, in milliseconds.
 *
 * #1734 introduced this bound at 10 s, which was the wrong size for the request that needed it: a
 * production sign-in spent 10 000 ms and 13 011 ms wall before answering 500, so the ceiling and the
 * platform's own cut-off were the same order of magnitude and the ceiling never produced a retry
 * (#2220). It comes down to 4 s here, and the request budget in `deadline.ts` is what actually bounds
 * a request: a single call can no longer consume the whole of one, and six sequential calls cannot
 * add up past the budget.
 *
 * 4 s rather than a tighter number on purpose. This ceiling is global - every query in the server -
 * and the tail of real statement durations was not measured from this seat before it shipped (no
 * observability access here). A cap below a legitimately slow report or export would turn it into a
 * 500 found by a customer; so it ships higher than the ideal and comes down when someone with the
 * telemetry can name the slowest real statement and the routes that exceed it. That is the ruling
 * recorded on #2220, and it is why the number is a compromise rather than a measurement.
 *
 * `DB_FETCH_TIMEOUT_MS` raises or lowers it per environment and is clamped to a range where it
 * cannot be set to something useless.
 */
export const DB_FETCH_TIMEOUT_MS_DEFAULT = 4_000
const DB_FETCH_TIMEOUT_MS_MIN = 500
const DB_FETCH_TIMEOUT_MS_MAX = 60_000

export const fetchTimeoutMs = (): number => {
  const raw =
    typeof process !== "undefined"
      ? process.env?.DB_FETCH_TIMEOUT_MS
      : undefined
  const parsed = raw === undefined ? NaN : Number(raw)
  if (!Number.isFinite(parsed)) return DB_FETCH_TIMEOUT_MS_DEFAULT
  return Math.min(
    Math.max(Math.round(parsed), DB_FETCH_TIMEOUT_MS_MIN),
    DB_FETCH_TIMEOUT_MS_MAX
  )
}

const isLocalNeonProxy = (connectionString: string): boolean => {
  try {
    return new URL(connectionString).hostname === LOCAL_NEON_PROXY_HOST
  } catch {
    return false
  }
}

const configureLocalNeonProxy = () => {
  const port = localNeonProxyPort(
    typeof process !== "undefined"
      ? process.env?.LOCAL_NEON_PROXY_PORT
      : undefined
  )
  neonConfig.fetchEndpoint = (host) =>
    host === LOCAL_NEON_PROXY_HOST
      ? `http://${host}:${port}/sql`
      : `https://${host}/sql`
  neonConfig.useSecureWebSocket = false
  neonConfig.pipelineTLS = false
  neonConfig.pipelineConnect = false
  const wsPort = localWsPort()
  if (wsPort) neonConfig.wsProxy = (host) => `${host}:${wsPort}/v1`
}

/** Minimal shape of the pool used for transactions, so tests can inject a fake. */
export type TransactionPool = { end: () => Promise<void> }

type TxRunner = <T>(
  run: (tx: Database) => Promise<T>,
  config?: unknown
) => Promise<T>

/**
 * Builds the real transaction runner: a short-lived Neon WebSocket pool per
 * transaction (BEGIN / COMMIT / ROLLBACK on one connection), closed afterwards.
 * A pool per call, never a shared one, because Workers forbid reusing I/O objects
 * across requests. Plain queries stay on the HTTP driver.
 */
export const createPoolTransactionRunner =
  (
    makePool: () => TransactionPool,
    wrap: (pool: TransactionPool) => Database = (pool) =>
      drizzlePool(pool as unknown as Pool, { schema }) as unknown as Database
  ): TxRunner =>
  async (run, config) => {
    // Timing is a no-op unless a request scope is open (see timing.ts, DB_TIMING_LOG=1).
    return timed("tx", async () => {
      const pool = makePool()
      try {
        const pooled = wrap(pool)
        return (await (
          pooled.transaction as unknown as (
            cb: (tx: Database) => Promise<unknown>,
            c?: unknown
          ) => Promise<unknown>
        ).call(
          pooled,
          run as (tx: Database) => Promise<unknown>,
          config
        )) as never
      } finally {
        await pool.end().catch(() => undefined)
      }
    })
  }

export const createDbClient = (connectionString: string): Database => {
  const local = isLocalNeonProxy(connectionString)
  if (local) configureLocalNeonProxy()
  // Every Neon HTTP round trip is bounded (#1734): without a signal a hung connect has no ceiling and
  // consumes the whole request. The bound is now the smaller of the per-call ceiling and what is left
  // of the request's budget (#2220), so six sequential calls cannot add up to a request that outlives
  // the wall limit. Composed with the opt-in timing wrapper rather than replacing it.
  const callCeiling = (): number =>
    perCallCeilingMs(
      fetchTimeoutMs(),
      remainingDbBudgetMs(),
      currentDbRequestBudgetMs()
    )
  const boundedFetch = withBoundedFetch(callCeiling, fetch)
  neonConfig.fetchFunction = dbTimingEnabled()
    ? (...args: Parameters<typeof fetch>) =>
        timed("http", () => boundedFetch(...args))
    : boundedFetch

  const sql = neon(connectionString)
  const db = drizzle(sql, { schema }) as unknown as Database

  // drizzle-orm/neon-http has no transactions (HTTP queries are stateless).
  // Production: run db.transaction on a real WebSocket connection so a failure
  // rolls everything back. The local test proxy speaks HTTP only, so there the
  // callback runs on the same client with no BEGIN/COMMIT (see docs/TESTING.md).
  const realLocalTx = local && localWsPort() !== undefined
  db.transaction = (
    local && !realLocalTx
      ? async <T>(run: (tx: Database) => Promise<T>): Promise<T> => run(db)
      : createPoolTransactionRunner(
          () => new Pool({ connectionString }) as unknown as TransactionPool
        )
  ) as typeof db.transaction

  return db
}
