/**
 * A bounded wait on every database round trip, and one retry for the narrow class of connection
 * failures where the statement never ran (#1734).
 *
 * The Neon HTTP driver takes as long as the network takes: `client.ts` builds it with no
 * `fetchOptions` and no signal, so a connect that hangs has no ceiling and burns the whole request.
 * A real sign-in at 17:56 EET on 2026-12-17 answered 500 with `NeonDbError` `08P01` "server shutting
 * down", and the retry 15 seconds later answered 200 in 3.0 s wall against 59 ms CPU: about 2.9 s of
 * that request was waiting, not working.
 *
 * ## Why only these codes are retried
 *
 * A retry is only safe when the statement cannot have run. `08P01` (protocol violation, which is what
 * Postgres returns while shutting down), `57P01` (admin shutdown) and `08003` (connection does not
 * exist) are raised while establishing the session, so the statement never reached the server and
 * running it again cannot duplicate anything.
 *
 * `08006` (`connection_failure`) is deliberately **not** here: it can be raised after the statement
 * was accepted, and a write retried at that point may execute twice. `08000` (`connection_exception`)
 * is not here either, and for the same reason: it is the generic class-08 member and does not itself
 * prove the session never established, so it cannot carry the "the statement never ran" argument the
 * other three do (agent-008's review on #1744 caught that inconsistency). A duplicate write is a worse
 * failure than a visible 500, and the queue's job is to make sign-in reliable, not to make writes
 * ambiguous.
 *
 * A bare `fetch` rejection is not retried either, for the same reason: it cannot be told apart from a
 * response that was lost after the server did the work.
 */

/** Connection-level SQLSTATEs that are raised before a statement runs. */
export const CONNECTION_LEVEL_CODES = [
  "08P01",
  "57P01",
  "08003",
] as const

const codeOf = (error: unknown): string | undefined => {
  if (typeof error !== "object" || error === null) return undefined
  const code = (error as { code?: unknown }).code
  return typeof code === "string" ? code : undefined
}

/** True when the error says the connection failed before the statement could run. */
export const isConnectionLevelBeforeExecution = (error: unknown): boolean => {
  const code = codeOf(error)
  return code !== undefined && (CONNECTION_LEVEL_CODES as readonly string[]).includes(code)
}

/**
 * Run once, and once more only if the first attempt failed on a connection-level error that cannot
 * have executed the statement. Any other failure is thrown as it is.
 */
export const withOneConnectionRetry =
  <Args extends unknown[], Result>(run: (...args: Args) => Promise<Result>) =>
  async (...args: Args): Promise<Result> => {
    try {
      return await run(...args)
    } catch (error) {
      if (!isConnectionLevelBeforeExecution(error)) throw error
      return run(...args)
    }
  }

/**
 * Wrap a `fetch` so every call carries a deadline. A caller that already passed a signal keeps it;
 * otherwise the call gets `AbortSignal.timeout(ms)`, which aborts the request and rejects the promise
 * when the bound is reached, so a hung connect cannot consume the whole request.
 */
export const withBoundedFetch =
  (timeoutMs: number, base: typeof fetch): typeof fetch =>
  (input, init) =>
    base(input, {
      ...init,
      signal: init?.signal ?? AbortSignal.timeout(timeoutMs),
    })
