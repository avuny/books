/**
 * A bounded wait on every database round trip (#1734).
 *
 * The Neon HTTP driver takes as long as the network takes: `client.ts` builds it with no
 * `fetchOptions` and no signal, so a connect that hangs has no ceiling and burns the whole request.
 * A real sign-in at 17:56 EET on 2026-12-17 answered 500 with `NeonDbError` `08P01` "server shutting
 * down", and the retry 15 seconds later answered 200 in 3.0 s wall against 59 ms CPU: about 2.9 s of
 * that request was waiting, not working.
 *
 * ## What is not here, and why
 *
 * An earlier draft of this file also retried once on `08P01`, `57P01` and `08003`. It was removed
 * before merge, not because the codes are wrong but because the code alone does not prove the
 * statement never ran: those are PostgreSQL's names for protocol violation, admin shutdown and
 * connection does not exist, and a failure that arrives after the server accepted a statement can
 * carry any of them. Retrying there can duplicate a write, and a duplicate write is worse than a
 * visible 500. The sign-in that succeeded on retry proves the next request worked, not that the
 * first one did nothing.
 *
 * The retry below is that remaining half, in the only shape the objection allows: it runs solely
 * where the caller declares the operation read-only or idempotent, so the caller - who knows
 * whether repeating the operation can duplicate anything - says so, rather than the wrapper
 * guessing from an error code. An operation nobody declared is never retried, whatever it failed
 * with, and a declared operation is retried at most once and only on a connection-level failure:
 * a genuine query error is the server's answer, not a dropped socket, and repeating it would only
 * ask the same question twice.
 */

/**
 * Wrap a `fetch` so every call carries a deadline.
 *
 * A caller that already passed a signal keeps it: the deadline is composed with that signal rather
 * than replacing it, so the request is aborted by whichever comes first - the caller's own abort or
 * the timeout. Replacing it would silently drop a caller's cancellation, and skipping it when a
 * signal is present would leave that round trip unbounded.
 */
export const withBoundedFetch =
  (timeoutMs: number | (() => number), base: typeof fetch): typeof fetch =>
  (input, init) => {
    // A function form lets the caller shorten the deadline per call - `client.ts` uses it to keep
    // every call inside what is left of the request's budget (#2220). `AbortSignal.timeout` needs a
    // non-negative integer, so a spent budget becomes the shortest possible deadline rather than 0.
    const ms = typeof timeoutMs === "function" ? timeoutMs() : timeoutMs
    const deadline = AbortSignal.timeout(Math.max(1, Math.round(ms)))
    return base(input, {
      ...init,
      signal: init?.signal
        ? AbortSignal.any([init.signal, deadline])
        : deadline,
    })
  }

/**
 * SQLSTATEs that name a connection-level failure rather than an answer from the server:
 * `08000` connection exception, `08003` connection does not exist, `08006` connection failure,
 * `08P01` protocol violation (the "server shutting down" of the 17:56 sign-in) and `57P01`
 * admin shutdown. Membership in this set never authorises a retry on its own - see
 * `retryOnceOnConnectionFailure`.
 */
export const CONNECTION_LEVEL_SQLSTATES = [
  "08000",
  "08003",
  "08006",
  "08P01",
  "57P01",
] as const

const connectionLevelSqlstates = new Set<string>(CONNECTION_LEVEL_SQLSTATES)

/**
 * Whether a failure carries a connection-level SQLSTATE, on the error itself or down its `cause`
 * chain (drivers wrap). Anything else - a query error, a constraint violation, an abort - is not
 * a dropped connection and is never retried.
 */
export const isConnectionLevelFailure = (error: unknown): boolean => {
  let current: unknown = error
  for (let depth = 0; depth < 5; depth += 1) {
    if (typeof current !== "object" || current === null) return false
    const { code, cause } = current as { code?: unknown; cause?: unknown }
    if (typeof code === "string" && connectionLevelSqlstates.has(code))
      return true
    current = cause
  }
  return false
}

/**
 * The caller's declaration that repeating an operation is safe: it either writes nothing
 * (`readOnly`) or writing it twice lands where writing it once lands (`idempotent`). There is
 * deliberately no way to ask for a retry without one of these, because the wrapper cannot infer
 * either from an error code.
 */
export type ConnectionRetryDeclaration =
  { readOnly: true } | { idempotent: true }

/**
 * Run an operation, and on a connection-level failure run it exactly once more.
 *
 * Only for operations the caller declares read-only or idempotent. The retry is immediate: the
 * next attempt is a new HTTP round trip on a new connection, which is the whole point, and a
 * sleep would only add its length to a request that has already waited. A second failure, and
 * any failure that is not connection-level, reaches the caller unchanged.
 */
/**
 * The message Neon's HTTP driver produces when it could not get a connection at all.
 *
 * This is the one failure that proves the statement never reached the server: the driver raises it
 * from its connection-acquisition path, before the SQL is sent, which is why a request that stalls
 * here leaves no row, no lock and no session behind. Production 2026-12-26 carried it with
 * `sourceError.retryable: true` and a timeout abort underneath (#2220).
 */
export const CONNECT_STAGE_MESSAGE = "Error connecting to database"

/**
 * Whether a failure happened while getting a connection, rather than while running a statement.
 *
 * Walks the `cause` chain and Neon's `sourceError` so a wrapped driver error is still recognised.
 * A timeout abort on its own is not enough: it says the wait was cut off, not where, and a cut-off
 * mid-statement is exactly the case that must not be retried.
 */
export const isConnectStallFailure = (error: unknown): boolean => {
  let current: unknown = error
  for (let depth = 0; depth < 5; depth += 1) {
    if (typeof current !== "object" || current === null) return false
    const { message, cause, sourceError } = current as {
      message?: unknown
      cause?: unknown
      sourceError?: unknown
    }
    if (typeof message === "string" && message.includes(CONNECT_STAGE_MESSAGE))
      return true
    current = cause ?? sourceError
  }
  return false
}

/**
 * Run an operation, and on a connect-stage stall run it exactly once more.
 *
 * This is safe for a write in a way a SQLSTATE never was: the failure says no connection was
 * obtained, so the statement cannot have run, and repeating it cannot duplicate anything. It is
 * still bounded to one extra attempt, still immediate (a sleep would only add to a request that has
 * already waited), and any other failure - a query error, a constraint violation, an abort that did
 * not come from the connect path - reaches the caller unchanged. Callers use this per statement, so
 * a retry can never re-run a step that already succeeded.
 */
export const retryOnceOnConnectStall = async <T>(
  operation: () => Promise<T>
): Promise<T> => {
  try {
    return await operation()
  } catch (error) {
    if (!isConnectStallFailure(error)) throw error
    return operation()
  }
}

export const retryOnceOnConnectionFailure = async <T>(
  operation: () => Promise<T>,
  declaration: ConnectionRetryDeclaration
): Promise<T> => {
  const declared =
    ("readOnly" in declaration && declaration.readOnly) ||
    ("idempotent" in declaration && declaration.idempotent)
  try {
    return await operation()
  } catch (error) {
    if (!declared || !isConnectionLevelFailure(error)) throw error
    return operation()
  }
}
