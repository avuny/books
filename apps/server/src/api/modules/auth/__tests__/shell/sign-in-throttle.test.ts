/**
 * The sign-in throttle's two counters (issue #1685).
 *
 * The address side now counts the platform address, which is the fix; what these tests pin is the half
 * that must NOT change: the counters are recomputed from the failure audit rows on every attempt, so a
 * successful sign-in cannot reset them, and a full counter refuses a correct password.
 */
import { beforeEach, describe, expect, it, vi } from "vitest"
import { AuthErrorCode } from "@avuny/contracts"
import { signIn } from "../../shell/auth.service.js"
import * as authRepo from "../../shell/auth.repo.js"
import * as usersModule from "../../../users/index.js"
import * as auditModule from "../../../audit/index.js"
import type { Database } from "@avuny/db"

vi.mock("../../shell/auth.repo.js", () => ({
  createSession: vi.fn(),
  rotateSession: vi.fn(),
  revokeSession: vi.fn(),
  findSessionById: vi.fn(),
  findSessionByPreviousRefreshHash: vi.fn(),
  countFailedSignInsForIdentifier: vi.fn(),
  countFailedSignInsForIp: vi.fn(),
  findActiveSessionsForUser: vi.fn(),
  revokeAllSessionsExcept: vi.fn(),
  revokeAllSessionsForUser: vi.fn(),
  updateUserPassword: vi.fn(),
}))

vi.mock("../../../users/index.js", () => ({
  createUser: vi.fn(),
  findUserById: vi.fn(),
  findUserByIdentifier: vi.fn(),
  normalizeIdentifier: vi.fn((v: string) => v),
  updateUserLastSignIn: vi.fn(),
  updateUserLastActive: vi.fn(),
  hashPassword: vi.fn().mockResolvedValue("new_hashed_pw"),
  verifyPassword: vi.fn(),
  verifyDummyPassword: vi.fn(),
  validatePassword: vi.fn(() => null),
  needsRehash: vi.fn(() => false),
}))

vi.mock("../../../audit/index.js", () => ({
  writeAuditEvent: vi.fn().mockResolvedValue(undefined),
  computeIdentifierHmac: vi.fn().mockReturnValue("hmac_test"),
}))

const mockDb = {} as Database
const input = {
  identifier: "owner@example.com",
  password: "correct horse battery staple",
  platform: "web" as const,
  ipAddress: "203.0.113.7",
}

describe("signIn throttle", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(auditModule.computeIdentifierHmac).mockReturnValue("hmac_test")
    vi.mocked(usersModule.findUserByIdentifier).mockResolvedValue({
      user: { id: "user-1", name: "Owner", status: "active", passwordHash: "hash" },
      identifier: { value: "owner@example.com", type: "email" },
    } as never)
    vi.mocked(usersModule.verifyPassword).mockResolvedValue(true)
    vi.mocked(usersModule.hashPassword).mockResolvedValue("new_hashed_pw")
    vi.mocked(authRepo.createSession).mockResolvedValue({ id: "sess-1" } as never)
    vi.mocked(authRepo.countFailedSignInsForIdentifier).mockResolvedValue(0)
    vi.mocked(authRepo.countFailedSignInsForIp).mockResolvedValue(0)
  })

  it("refuses a correct password when the identifier counter is at the threshold", async () => {
    vi.mocked(authRepo.countFailedSignInsForIdentifier).mockResolvedValue(5)

    const result = await signIn(mockDb, input)

    expect(result).toMatchObject({ success: false, error: AuthErrorCode.TOO_MANY_ATTEMPTS })
    // A correct password must not be a way past a full counter, so the password is never even checked.
    expect(usersModule.verifyPassword).not.toHaveBeenCalled()
  })

  it("keeps the failure counts across a successful sign-in", async () => {
    const first = await signIn(mockDb, input)
    expect(first.success).toBe(true)
    // The success is audited as a success, which is not a row either counter matches.
    expect(auditModule.writeAuditEvent).toHaveBeenCalledWith(
      mockDb,
      expect.objectContaining({ eventType: "auth.sign_in", outcome: "success" })
    )

    // The counters are recomputed on every attempt: the success above reset nothing, so a full
    // counter still refuses the next attempt.
    vi.mocked(authRepo.countFailedSignInsForIdentifier).mockResolvedValue(5)
    const second = await signIn(mockDb, input)

    expect(second).toMatchObject({ success: false, error: AuthErrorCode.TOO_MANY_ATTEMPTS })
    expect(authRepo.countFailedSignInsForIdentifier).toHaveBeenCalledTimes(2)
  })

  it("counts the address it is given, so a forged header cannot reach a different bucket", async () => {
    await signIn(mockDb, input)
    expect(authRepo.countFailedSignInsForIp).toHaveBeenCalledWith(
      mockDb,
      "203.0.113.7",
      expect.any(Date)
    )
  })
})
