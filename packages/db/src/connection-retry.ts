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
const TIMEOUT_ABORT_CODE = 23 // DOMException.TIMEOUT_ERR

/**
 * Whether a failure is the driver's bounded-fetch timeout, down its `cause`/`sourceError` chain.
 *
 * This is the shape the recorded stall actually arrives in, and it carries no SQLSTATE at all. The
 * locked driver (`@neondatabase/serverless` 0.10.4) turns a rejected fetch into a `NeonDbError`
 * whose `code` is `undefined` and whose `sourceError` is the `TimeoutError` our own
 * `AbortSignal.timeout` raised; `cause` is not used. Measured rather than read: a client built with
 * `withBoundedFetch(300, fetch)` pointed at a socket that accepts and never answers threw
 * `NeonDbError: Error connecting to database: The operation was aborted due to timeout`, `code`
 * undefined, `sourceError.name === "TimeoutError"`, `sourceError.code === 23`.
 *
 * A SQLSTATE-only test called that failure "not a dropped connection" and never retried it, so the
 * change would have been inert for exactly the stall it was written for (#2223, caught by agent-002
 * at head `94039575`). A timeout abort is still only permission to consider a retry: the
 * declaration gate below decides, because an aborted fetch does not prove the statement never ran.
 */
const isTimeoutAbort = (error: unknown): boolean => {
  let current: unknown = error
  for (let depth = 0; depth < 5; depth += 1) {
    if (typeof current !== "object" || current === null) return false
    const { name, code, cause, sourceError } = current as {
      name?: unknown
      code?: unknown
      cause?: unknown
      sourceError?: unknown
    }
    if (name === "TimeoutError" || name === "AbortError") return true
    if (code === TIMEOUT_ABORT_CODE) return true
    current = sourceError ?? cause
  }
  return false
}

/**
 * Whether a failure is connection-level: a connection SQLSTATE, or the driver's own timeout abort,
 * on the error itself or down its `cause`/`sourceError` chain (drivers wrap). Anything else - a
 * query error, a constraint violation - is the server's answer and is never retried.
 */
export const isConnectionLevelFailure = (error: unknown): boolean => {
  if (isTimeoutAbort(error)) return true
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
 *
 * `readOnly` IS A SAFETY ASSERTION, NOT A PERFORMANCE FLAG. Marking a call read-only promises, on
 * your own authority, that running it twice leaves the database as running it once leaves it. If
 * that is wrong the retry corrupts state and nothing in this wrapper can catch it: the declaration
 * is the only thing standing between a dropped connection and a duplicated write. If you cannot say
 * in one sentence why repeating the call is harmless, do not declare it.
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
