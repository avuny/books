import { parseApiError } from "@workspace/ui/lib/api-error"

/**
 * What a failed charge tells us about the sale on the server (#1613).
 *
 * `UNKNOWN` means documents may have been posted and the request's outcome is not known: a transport
 * failure, a 5xx, or a sale the server says is still in progress. The only safe next move is the same
 * idempotency key, which resumes the sale and adopts the documents that already exist. A fresh key
 * here is how one failed attempt becomes two confirmed orders.
 *
 * `REJECTED` means the server answered with a domain refusal and no sale is waiting on this key, so
 * the next attempt is a new sale and takes a new key.
 */
export type ChargeOutcome = "UNKNOWN" | "REJECTED"

/** A refusal that still means the sale exists and must be resumed with the same key. */
const RESUME_CODES: ReadonlySet<string> = new Set(["POS_SALE_IN_PROGRESS"])

/**
 * A refusal that ends the sale: the server reversed what it had posted, so there is nothing left to retry
 * (#1855). "Press the button again" is not a way out of this state - the next press is a new sale.
 */
const TERMINAL_CODES: ReadonlySet<string> = new Set(["POS_SALE_COMPENSATED"])

const record = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null

const statusOf = (error: unknown): number | null => {
  if (!record(error)) return null
  const response = record(error.response) ? error.response : undefined
  const status = response?.status ?? error.status
  return typeof status === "number" ? status : null
}

export function chargeOutcome(error: unknown): ChargeOutcome {
  const status = statusOf(error)
  // No response at all: the request may have reached the server and died there, which is exactly the
  // Worker subrequest or CPU kill that leaves a Confirmed order behind.
  if (status === null) return "UNKNOWN"
  if (status >= 500 || status === 408 || status === 429) return "UNKNOWN"
  const { code } = parseApiError(error)
  if (code && RESUME_CODES.has(code)) return "UNKNOWN"
  return "REJECTED"
}

export type ChargeFailure = {
  /** The key the next attempt must use. The same key on UNKNOWN is the whole point. */
  key: string
  outcome: ChargeOutcome
  /** True while a sale may exist: the cart is locked and the next press resumes it. */
  unresolved: boolean
  /** Whether to show the "press again to resume" hint. */
  retry: boolean
  /** The sale is over and was reversed: the screen offers a new sale instead of a retry (#1855). */
  terminal: boolean
}

/**
 * What the screen does after a failed charge. Kept pure and separate from the component so the one
 * property that matters can be tested directly: a failure whose outcome is unknown never mints a key.
 */
export function afterChargeFailure(
  currentKey: string,
  error: unknown,
  makeKey: () => string
): ChargeFailure {
  const outcome = chargeOutcome(error)
  const { code } = parseApiError(error)
  const terminal = Boolean(code && TERMINAL_CODES.has(code))
  if (outcome === "UNKNOWN")
    return {
      key: currentKey,
      outcome,
      unresolved: true,
      retry: true,
      terminal: false,
    }
  // A terminal refusal is still a refusal: the key is spent and the next press is a new sale. What changes is the
  // hint - telling the cashier to press again for a sale the server already reversed is the wrong instruction.
  return {
    key: makeKey(),
    outcome,
    unresolved: false,
    retry: !terminal,
    terminal,
  }
}
