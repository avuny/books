import { describe, expect, it } from "vitest"
import {
  MAX_FAILURE_REASON_LENGTH,
  redactSecretsInText,
  sanitizeFailureReason,
  truncateText,
} from "./provider-failure.js"

describe("provider failure text (A5-01a)", () => {
  it("keeps an ordinary failure message as it is", () => {
    expect(sanitizeFailureReason("card_declined: insufficient funds")).toEqual({
      reason: "card_declined: insufficient funds",
      truncated: false,
    })
  })

  it("treats anything that is not a usable string as no reason", () => {
    expect(sanitizeFailureReason(undefined)).toEqual({
      reason: null,
      truncated: false,
    })
    expect(sanitizeFailureReason(42)).toEqual({
      reason: null,
      truncated: false,
    })
    expect(sanitizeFailureReason("   \n\t ")).toEqual({
      reason: null,
      truncated: false,
    })
    expect(sanitizeFailureReason("\u0000\u0007")).toEqual({
      reason: null,
      truncated: false,
    })
  })

  it("flattens control characters and newlines into single spaces", () => {
    expect(
      sanitizeFailureReason("declined\r\n\ton\tline\u0007two").reason
    ).toBe("declined on line two")
  })

  it("bounds the length and says it was cut", () => {
    const long = "x".repeat(MAX_FAILURE_REASON_LENGTH * 3)
    const out = sanitizeFailureReason(long)
    expect(out.truncated).toBe(true)
    expect(out.reason).toHaveLength(MAX_FAILURE_REASON_LENGTH)
    expect(out.reason!.endsWith("…")).toBe(true)
    expect(
      sanitizeFailureReason("y".repeat(MAX_FAILURE_REASON_LENGTH))
    ).toEqual({
      reason: "y".repeat(MAX_FAILURE_REASON_LENGTH),
      truncated: false,
    })
  })

  it("removes credentials a gateway might echo back", () => {
    const text =
      "auth failed for sk_live_abcd1234efgh5678 with Bearer eyJhbGciOiJIUzI1NiJ9 and token=abc123 plus a1B2c3D4e5F6g7H8i9J0k1L2m3N4o5P6"
    const out = redactSecretsInText(text)
    expect(out).not.toContain("sk_live_")
    expect(out).not.toContain("eyJhbGciOiJIUzI1NiJ9")
    expect(out).not.toContain("abc123")
    expect(out).not.toContain("a1B2c3D4e5F6g7H8i9J0k1L2m3N4o5P6")
    expect(out).toContain("[redacted]")
    expect(out).toContain("auth failed for")
  })

  it("leaves ordinary words and short ids alone", () => {
    expect(
      redactSecretsInText(
        "insufficient funds, reference TRX-9, invoice INV-2026-0042"
      )
    ).toBe("insufficient funds, reference TRX-9, invoice INV-2026-0042")
  })

  it("marks a cut string with an ellipsis and leaves short ones untouched", () => {
    expect(truncateText("short", 10)).toBe("short")
    expect(truncateText("abcdefghijkl", 10)).toBe("abcdefghi…")
  })
})
