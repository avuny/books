import { describe, expect, it } from "vitest"

import { afterChargeFailure, chargeOutcome } from "./charge-outcome"

// #1613: a charge whose outcome is unknown must keep its idempotency key. A resume that mints a fresh
// key is the same duplicate-order bug with more steps, so the key surviving the retry is the property
// these tests pin, not the 500 path on its own.

const KEY = "8f3d1c2a-4b5e-4f6a-9c7d-2e1f0a9b8c7d"
let minted = 0
const makeKey = () => `new-key-${++minted}`

const httpError = (status: number, code?: string) => ({
  response: {
    status,
    data: code ? { success: false, code, message: code } : undefined,
  },
})

describe("what a failed charge tells us", () => {
  it("treats a server error as unknown, because the request may have posted documents", () => {
    expect(chargeOutcome(httpError(500))).toBe("UNKNOWN")
    expect(chargeOutcome(httpError(503))).toBe("UNKNOWN")
  })

  it("treats a transport failure with no response as unknown", () => {
    expect(chargeOutcome(new Error("Network Error"))).toBe("UNKNOWN")
    expect(chargeOutcome(undefined)).toBe("UNKNOWN")
  })

  it("treats a sale that is still in progress as unknown, because it exists and must be resumed", () => {
    expect(chargeOutcome(httpError(409, "POS_SALE_IN_PROGRESS"))).toBe(
      "UNKNOWN"
    )
  })

  it("treats a domain refusal as rejected, because no sale is waiting on the key", () => {
    expect(chargeOutcome(httpError(422, "POS_SALE_COMPENSATED"))).toBe(
      "REJECTED"
    )
    expect(chargeOutcome(httpError(403, "ROLE_PERMISSION_DENIED"))).toBe(
      "REJECTED"
    )
    expect(chargeOutcome(httpError(422, "TAX_CLASS_UNRESOLVED"))).toBe(
      "REJECTED"
    )
  })
})

describe("what the screen does after a failed charge", () => {
  it("keeps the same key when the outcome is unknown, so the next press resumes that sale", () => {
    minted = 0
    const failure = afterChargeFailure(KEY, httpError(500), makeKey)
    expect(failure.key).toBe(KEY)
    expect(failure.unresolved).toBe(true)
    expect(failure.retry).toBe(true)
    expect(minted).toBe(0)
  })

  it("keeps the same key after a transport failure too", () => {
    minted = 0
    expect(
      afterChargeFailure(KEY, new Error("Network Error"), makeKey).key
    ).toBe(KEY)
    expect(minted).toBe(0)
  })

  it("mints a new key only when the server refused the sale outright", () => {
    minted = 0
    const failure = afterChargeFailure(
      KEY,
      httpError(422, "POS_SALE_COMPENSATED"),
      makeKey
    )
    expect(failure.key).not.toBe(KEY)
    expect(failure.unresolved).toBe(false)
    expect(minted).toBe(1)
  })

  it("never leaves the screen unlocked after an unknown outcome", () => {
    // Locked means the cart cannot change under a key whose sale may exist.
    expect(afterChargeFailure(KEY, httpError(502), makeKey).unresolved).toBe(
      true
    )
  })

  it("marks a compensated sale terminal, so the screen offers a new sale instead of a retry (#1855)", () => {
    const failure = afterChargeFailure(
      KEY,
      httpError(422, "POS_SALE_COMPENSATED"),
      makeKey
    )
    // The server reversed what it posted: there is nothing left to resume, and "press again" is the wrong advice.
    expect(failure.terminal).toBe(true)
    expect(failure.retry).toBe(false)
    expect(failure.unresolved).toBe(false)
  })

  it("does not call an ordinary refusal terminal", () => {
    const failure = afterChargeFailure(
      KEY,
      httpError(422, "TAX_CLASS_UNRESOLVED"),
      makeKey
    )
    expect(failure.terminal).toBe(false)
    expect(failure.retry).toBe(true)
  })
})
