import { describe, expect, it } from "vitest"
import {
  ChangePosPinSchema,
  EnrollPosPinSchema,
  PosPinStatusDtoSchema,
  SetPosPinEligibilitySchema,
} from "./schemas.js"

describe("POS PIN contract schemas", () => {
  it("accepts 4 to 8 digit PINs and trims whitespace", () => {
    expect(EnrollPosPinSchema.parse({ pin: " 1234 " })).toEqual({ pin: "1234" })
    expect(EnrollPosPinSchema.parse({ pin: "12345678" })).toEqual({
      pin: "12345678",
    })
  })

  it("rejects non-digit or out-of-range PINs", () => {
    expect(() => EnrollPosPinSchema.parse({ pin: "123" })).toThrow()
    expect(() => EnrollPosPinSchema.parse({ pin: "123456789" })).toThrow()
    expect(() => EnrollPosPinSchema.parse({ pin: "12ab" })).toThrow()
  })

  it("rejects ChangePosPinSchema when newPin equals currentPin", () => {
    expect(() =>
      ChangePosPinSchema.parse({ currentPin: "1234", newPin: "1234" })
    ).toThrow()
    expect(
      ChangePosPinSchema.parse({ currentPin: "1234", newPin: "5678" })
    ).toEqual({ currentPin: "1234", newPin: "5678" })
  })

  it("validates SetPosPinEligibilitySchema and PosPinStatusDtoSchema without secret fields", () => {
    expect(SetPosPinEligibilitySchema.parse({ isPosPinEligible: true })).toEqual({
      isPosPinEligible: true,
    })

    const dto = PosPinStatusDtoSchema.parse({
      orgId: "00000000-0000-4000-8000-000000000001",
      memberId: "00000000-0000-4000-8000-000000000002",
      isEligible: true,
      status: "active",
      enrolledAt: "2026-12-08T12:00:00.000Z",
      updatedAt: "2026-12-08T12:00:00.000Z",
      revokedAt: null,
      resetAt: null,
      lockedUntil: null,
      failedAttempts: 0,
    })
    expect(dto.status).toBe("active")
    expect("pinHash" in dto).toBe(false)
    expect("pinSalt" in dto).toBe(false)
  })
})
