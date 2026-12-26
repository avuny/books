import { AsyncLocalStorage } from "node:async_hooks"

/**
 * One deadline for all the database work a single request does (#2220).
 *
 * The per-call ceiling in `client.ts` bounds one round trip, but a request that makes several calls
 * in sequence multiplies it: `signIn` issues six, so a per-call ceiling of ten seconds allowed a
 * sign-in to wait a minute in the worst case and still answer 500 when the platform cut it off
 * first. Production showed exactly that on 2026-12-26 - two `POST /api/auth/sign-in` requests at
 * 10 000 ms and 13 011 ms wall, both `NeonDbError: Error connecting to database: The operation was
 * aborted due to timeout`.
 *
 * So the request gets a budget, and every call inside it is bounded by whichever is smaller: the
 * per-call ceiling or what is left of the budget. A call made after the budget is spent fails
 * immediately instead of starting a round trip the request cannot afford to finish.
 *
 * The scope is an AsyncLocalStorage, the same mechanism `timing.ts` uses for the same reason: the
 * fetch wrapper is installed once on the client, and the deadline belongs to the request rather
 * than to the client. Nothing is recorded and no query changes; the only effect is a shorter abort
 * deadline on a call made late in a request.
 */
export const DB_REQUEST_DEADLINE_MS_DEFAULT = 8_000
const DB_REQUEST_DEADLINE_MS_MIN = 1_000
const DB_REQUEST_DEADLINE_MS_MAX = 20_000

/**
 * The request budget, in milliseconds. `DB_REQUEST_DEADLINE_MS` overrides it per environment and is
 * clamped to a range where it is neither so small that a working query is cut off nor so large that
 * the budget stops being a bound.
 */
export const dbRequestDeadlineMs = (raw?: string): number => {
  const parsed = raw === undefined ? NaN : Number(raw)
  if (!Number.isFinite(parsed)) return DB_REQUEST_DEADLINE_MS_DEFAULT
  return Math.min(
    Math.max(Math.round(parsed), DB_REQUEST_DEADLINE_MS_MIN),
    DB_REQUEST_DEADLINE_MS_MAX
  )
}

const envDeadlineMs = (): number =>
  dbRequestDeadlineMs(
    typeof process !== "undefined"
      ? process.env?.DB_REQUEST_DEADLINE_MS
      : undefined
  )

type DeadlineScope = { deadlineAt: number }

const storage = new AsyncLocalStorage<DeadlineScope>()

/** Run `fn` with one database budget for the whole request. */
export const runWithDbRequestDeadline = <T>(
  fn: () => Promise<T>,
  totalMs?: number
): Promise<T> =>
  storage.run(
    { deadlineAt: performance.now() + Math.max(1, totalMs ?? envDeadlineMs()) },
    fn
  )

/**
 * What is left of the request's budget, or `undefined` when no budget is open - a caller outside a
 * request (a script, a test, a scheduled job that sets none) keeps the plain per-call ceiling.
 */
export const remainingDbBudgetMs = (): number | undefined => {
  const scope = storage.getStore()
  if (!scope) return undefined
  return Math.max(0, Math.round(scope.deadlineAt - performance.now()))
}
