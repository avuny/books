/**
 * #2220: the last-sign-in write is retried, because it is now safe to repeat.
 *
 * #2223 left this one write out of the retry for a reason that was true of the repository then: it
 * minted a fresh timestamp per call and wrote it unconditionally, so a second attempt stamped a later
 * time over state a concurrent request may already have moved. The cure is at the repository - the
 * caller captures one timestamp per sign-in and the write only advances the row - and these cases pin
 * the service half of it: the retry happens, and every attempt carries the same captured value.
 *
 * The database-level half - that the replay leaves the same value and that an older attempt cannot
 * regress a newer one - is in `../../sign-in-last-signin-write.int.test.ts`, where the row is real.
 */
import { beforeEach, describe, expect, it, vi } from "vitest"
import { signIn } from "../../shell/auth.service.js"
import * as authRepo from "../../shell/auth.repo.js"
import * as usersModule from "../../../users/index.js"
import * as auditModule from "../../../audit/index.js"
import type { Database } from "@avuny/db"

vi.mock("../../shell/auth.repo.js", () => ({
  createSession: vi.fn(),
  findSessionBySignInRequestId: vi.fn(),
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

/**
 * The driver's measured stall shape, as it arrives here: a `NeonDbError` with no SQLSTATE whose
 * `sourceError` is the `TimeoutError` our own deadline raised. A synthetic `08006` would prove the
 * retry against an error production does not emit - the mistake #2223's first predicate made.
 */
const lostConnection = () =>
  Object.assign(
    new Error(
      "Error connecting to database: The operation was aborted due to timeout"
    ),
    {
      name: "NeonDbError",
      sourceError: new DOMException(
        "The operation was aborted due to timeout",
        "TimeoutError"
      ),
    }
  )
const withCode = (code: string, message: string) =>
  Object.assign(new Error(message), { code })

const input = {
  identifier: "owner@example.com",
  password: "correct horse battery staple",
  platform: "web" as const,
  ipAddress: "203.0.113.7",
}

describe("the last-sign-in write is retried with the sign-in's own timestamp (#2220)", () => {
  beforeEach(() => {
    vi.resetAllMocks()
    vi.mocked(usersModule.normalizeIdentifier).mockImplementation(
      (v: string) => v
    )
    vi.mocked(auditModule.computeIdentifierHmac).mockReturnValue("hmac_test")
    vi.mocked(usersModule.findUserByIdentifier).mockResolvedValue({
      user: {
        id: "user-1",
        name: "Owner",
        status: "active",
        passwordHash: "hash",
      },
      identifier: { value: "owner@example.com", type: "email" },
    } as never)
    vi.mocked(usersModule.verifyPassword).mockResolvedValue(true)
    vi.mocked(usersModule.updateUserLastSignIn).mockResolvedValue(
      undefined as never
    )
    vi.mocked(authRepo.createSession).mockResolvedValue({
      id: "sess-1",
    } as never)
    vi.mocked(authRepo.countFailedSignInsForIdentifier).mockResolvedValue(0)
    vi.mocked(authRepo.countFailedSignInsForIp).mockResolvedValue(0)
    vi.mocked(auditModule.writeAuditEvent).mockResolvedValue(undefined)
  })

  it("retries a stalled last-sign-in write once and completes the sign-in", async () => {
    vi.mocked(usersModule.updateUserLastSignIn)
      .mockRejectedValueOnce(lostConnection())
      .mockResolvedValueOnce(undefined as never)

    const result = await signIn(mockDb, input)

    expect(usersModule.updateUserLastSignIn).toHaveBeenCalledTimes(2)
    const [first, second] = vi.mocked(usersModule.updateUserLastSignIn).mock
      .calls
    // The value is captured once, before the write, and both attempts carry that same value. A
    // repository that minted its own timestamp would hand the retry a later one, and the replay
    // would no longer be the first attempt's write.
    expect(first?.[2]).toBeInstanceOf(Date)
    expect(second?.[2]).toBe(first?.[2])
    expect(result.success).toBe(true)
  })

  it("gives up after the one retry rather than looping on a write that keeps failing", async () => {
    vi.mocked(usersModule.updateUserLastSignIn).mockRejectedValue(
      lostConnection()
    )

    await expect(signIn(mockDb, input)).rejects.toThrow("aborted due to timeout")
    expect(usersModule.updateUserLastSignIn).toHaveBeenCalledTimes(2)
  })

  it("never retries a failure the server answered", async () => {
    // A query error is an answer, not a dropped socket; repeating it would only ask twice.
    vi.mocked(usersModule.updateUserLastSignIn).mockRejectedValue(
      withCode("23505", "duplicate key value violates unique constraint")
    )

    await expect(signIn(mockDb, input)).rejects.toThrow("duplicate key value")
    expect(usersModule.updateUserLastSignIn).toHaveBeenCalledTimes(1)
  })
})
