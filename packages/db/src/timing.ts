import { AsyncLocalStorage } from "node:async_hooks"

/**
 * Per-request database timing, for diagnosing slow waits (issue: prod 1102 / exceededCpu, todo "DB wall time").
 *
 * Off unless `DB_TIMING_LOG=1` is set in the runtime environment: the fetch wrapper is only installed then,
 * and `recordDbCall` is a no-op when no request scope is open. Nothing here changes a query or its result.
 */
export type DbTimingScope = {
  /** Neon HTTP round trips (one per plain query). */
  httpCalls: number
  httpMs: number
  httpMaxMs: number
  /** WebSocket transactions: connect + BEGIN ... COMMIT + close, as one number per transaction. */
  txCalls: number
  txMs: number
}

const storage = new AsyncLocalStorage<DbTimingScope>()

export const dbTimingEnabled = (): boolean =>
  typeof process !== "undefined" && process.env?.DB_TIMING_LOG === "1"

export const newDbTimingScope = (): DbTimingScope => ({
  httpCalls: 0,
  httpMs: 0,
  httpMaxMs: 0,
  txCalls: 0,
  txMs: 0,
})

export const runWithDbTiming = <T>(scope: DbTimingScope, fn: () => Promise<T>): Promise<T> =>
  storage.run(scope, fn)

export const recordDbCall = (kind: "http" | "tx", ms: number): void => {
  const s = storage.getStore()
  if (!s) return
  if (kind === "http") {
    s.httpCalls += 1
    s.httpMs += ms
    if (ms > s.httpMaxMs) s.httpMaxMs = ms
  } else {
    s.txCalls += 1
    s.txMs += ms
  }
}

/** Times one call and records it. Records failures too: a slow failing query is the interesting case. */
export const timed = async <T>(kind: "http" | "tx", fn: () => Promise<T>): Promise<T> => {
  const start = performance.now()
  try {
    return await fn()
  } finally {
    recordDbCall(kind, performance.now() - start)
  }
}

/**
 * The Neon region from a connection string host (for example `ep-x-pooler.eu-central-1.aws.neon.tech` gives
 * `eu-central-1`). Returns only the region, never the host, user or password.
 */
export const neonRegionOf = (connectionString: string | undefined): string | null => {
  if (!connectionString) return null
  try {
    const m = /\.([a-z]{2}-[a-z]+-\d+)\./.exec(new URL(connectionString).hostname)
    return m?.[1] ?? null
  } catch {
    return null
  }
}
