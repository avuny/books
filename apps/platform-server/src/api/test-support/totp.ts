import { PLATFORM_TOTP_PERIOD_SECONDS } from "@avuny/contracts/platform-admin"
import { totpCode } from "../modules/platform-auth/platform-auth.crypto.js"

/**
 * TOTP helpers for the platform integration suites (issue #113).
 *
 * A code is minted for one 30s step and the server accepts it for that step
 * plus one either side, so a code generated in the last second of a step has
 * the least margin left before it stops verifying. Under CI load a request that
 * queues behind other work can burn that margin, which is how `enroll-totp`
 * failed intermittently with INVALID_CREDENTIALS while nothing in the change
 * touched the path. These helpers keep the code as fresh as possible and give a
 * rejected code exactly one more chance.
 */

const STEP_MS = PLATFORM_TOTP_PERIOD_SECONDS * 1000

/** Milliseconds left in the TOTP step that contains `now`. */
export const msLeftInTotpStep = (now: number = Date.now()): number =>
  STEP_MS - (now % STEP_MS)

const sleep = (ms: number): Promise<void> =>
  new Promise((resolve) => setTimeout(resolve, ms))

/**
 * A code for the step in use right now. When the current step is about to roll
 * over, wait for the next one first so the code cannot be generated with almost
 * no validity left.
 */
export const freshTotpCode = async (
  secret: string,
  minMarginMs: number = 2_000
): Promise<string> => {
  const left = msLeftInTotpStep()
  if (left < minMarginMs) await sleep(left + 25)
  return totpCode(secret)
}

/** The part of a route response the retry reads. */
export interface TotpOutcome {
  status: number
  body: { code?: string }
}

/** True when the server rejected the TOTP code itself. */
export const isTotpRejection = (outcome: TotpOutcome): boolean =>
  outcome.status === 401 && outcome.body.code === "INVALID_CREDENTIALS"

/**
 * Runs a TOTP-guarded request with a fresh code, and retries once with another
 * fresh code when the server rejects the code. Anything else (a wrong ticket, a
 * 500, a success) returns as-is: only a rejected code can be a clock race, and
 * a test that means to send a bad code must not use this helper.
 */
export const withFreshTotp = async <T extends TotpOutcome>(
  attempt: (code: string) => Promise<T>,
  secret: string
): Promise<T> => {
  const first = await attempt(await freshTotpCode(secret))
  if (!isTotpRejection(first)) return first
  return attempt(await freshTotpCode(secret))
}
