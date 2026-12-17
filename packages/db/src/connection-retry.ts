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
 * A retry belongs here only once it can be limited to operations that are explicitly read-only or
 * idempotent, which means the caller says so rather than the wrapper guessing from an error code.
 * That is #1734's remaining half.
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
  (timeoutMs: number, base: typeof fetch): typeof fetch =>
  (input, init) =>
    base(input, {
      ...init,
      signal: init?.signal
        ? AbortSignal.any([init.signal, AbortSignal.timeout(timeoutMs)])
        : AbortSignal.timeout(timeoutMs),
    })
