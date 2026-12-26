/**
 * #2223: the sign-in writes are retried, and only where the request id makes that safe.
 *
 * #2220's suite pins the other half - a write with no key behind it is attempted once and fails
 * visibly - and those cases stay exactly as they were. These are the cases the key changes: with a
 * request id present the write is declared idempotent, so a connection-level failure is retried once
 * and the sign-in completes; a failure that is not connection-level is never retried, key or not,
 * because the server answered rather than dropping the socket.
 *
 * The database-level half - that the retry leaves one row rather than two - is in
 * `../../sign-in-at-most-once.int.test.ts`, where the unique index and a lost response are real.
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
 * A connection-level failure - the only kind the retry acts on. The code matters: a plain `Error`
 * with the driver's wording is not connection-level to `isConnectionLevelFailure`, which is why
 * #2220's suite can assert one attempt on it while these assert two.
 */
const connectStall = () =>
  Object.assign(
    new Error(
      "Error connecting to database: The operation was aborted due to timeout"
    ),
    { code: "08006" }
  )
const withCode = (code: string, message: string) =>
  Object.assign(new Error(message), { code })

const input = (requestId?: string) => ({
  identifier: "owner@example.com",
  password: "correct horse battery staple",
  platform: "web" as const,
  ipAddress: "203.0.113.7",
  ...(requestId === undefined ? {} : { requestId }),
})

describe("sign-in writes carry the request id as their idempotency key (#2223)", () => {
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

  it("retries a stalled session write once, and completes the sign-in", async () => {
    vi.mocked(authRepo.createSession)
      .mockRejectedValueOnce(connectStall())
      .mockResolvedValueOnce({ id: "sess-1" } as never)

    const result = await signIn(mockDb, input("req-1"))

    expect(authRepo.createSession).toHaveBeenCalledTimes(2)
    // The key travels with the write, which is what lets the retry reconcile instead of duplicate.
    expect(vi.mocked(authRepo.createSession).mock.calls[0]?.[1]).toMatchObject({
      signInRequestId: "req-1",
    })
    expect(result.success).toBe(true)
  })

  it("retries a stalled audit write once, and completes the sign-in", async () => {
    vi.mocked(auditModule.writeAuditEvent)
      .mockRejectedValueOnce(connectStall())
      .mockResolvedValueOnce(undefined)

    const result = await signIn(mockDb, input("req-2"))

    expect(auditModule.writeAuditEvent).toHaveBeenCalledTimes(2)
    expect(
      vi.mocked(auditModule.writeAuditEvent).mock.calls[0]?.[1]
    ).toMatchObject({
      eventType: "auth.sign_in",
      signInRequestId: "req-2",
    })
    expect(result.success).toBe(true)
  })

  it("attempts a stalled session write once when no request id can key it", async () => {
    // No key, no idempotency to declare: this is #2220's behaviour, kept rather than assumed.
    vi.mocked(authRepo.createSession).mockRejectedValue(connectStall())

    await expect(signIn(mockDb, input())).rejects.toThrow(
      "Error connecting to database"
    )
    expect(authRepo.createSession).toHaveBeenCalledTimes(1)
    expect(vi.mocked(authRepo.createSession).mock.calls[0]?.[1]).toMatchObject({
      signInRequestId: undefined,
    })
  })

  it("never retries a failure the server answered, key or not", async () => {
    // A query error is an answer, not a dropped socket; repeating it would only ask twice.
    vi.mocked(authRepo.createSession).mockRejectedValue(
      withCode("23505", "duplicate key value violates unique constraint")
    )

    await expect(signIn(mockDb, input("req-3"))).rejects.toThrow(
      "duplicate key value"
    )
    expect(authRepo.createSession).toHaveBeenCalledTimes(1)
  })

  it("keys the failure-path audit row too, so a retried failure is one row", async () => {
    vi.mocked(usersModule.verifyPassword).mockResolvedValue(false)
    vi.mocked(auditModule.writeAuditEvent)
      .mockRejectedValueOnce(connectStall())
      .mockResolvedValueOnce(undefined)

    const result = await signIn(mockDb, input("req-4"))

    expect(result.success).toBe(false)
    expect(auditModule.writeAuditEvent).toHaveBeenCalledTimes(2)
    expect(
      vi.mocked(auditModule.writeAuditEvent).mock.calls[1]?.[1]
    ).toMatchObject({
      outcome: "failure",
      signInRequestId: "req-4",
    })
  })
})
