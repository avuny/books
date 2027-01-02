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
    // The key travels with the write, and both attempts carry the same one, which is what lets the
    // retry reconcile instead of duplicate.
    const [first, second] = vi.mocked(authRepo.createSession).mock.calls
    expect(first?.[1].signInRequestId).toBeTruthy()
    expect(second?.[1].signInRequestId).toBe(first?.[1].signInRequestId)
    expect(result.success).toBe(true)
  })

  it("retries a stalled audit write once, and completes the sign-in", async () => {
    vi.mocked(auditModule.writeAuditEvent)
      .mockRejectedValueOnce(connectStall())
      .mockResolvedValueOnce(undefined)

    const result = await signIn(mockDb, input("req-2"))

    expect(auditModule.writeAuditEvent).toHaveBeenCalledTimes(2)
    const [first, second] = vi.mocked(auditModule.writeAuditEvent).mock.calls
    expect(first?.[1]).toMatchObject({ eventType: "auth.sign_in" })
    expect(second?.[1].signInRequestId).toBe(first?.[1].signInRequestId)
    expect(result.success).toBe(true)
  })

  it("mints the key itself, and never takes it from the request", async () => {
    // The safety of the duplicate branch rests on this: a caller-chosen key would let a caller aim
    // at a session that already exists. `requestId` is the client-influenceable header value, so it
    // must not be the key - not equal to it, and not derived from it.
    await signIn(mockDb, input("client-chosen-request-id"))

    const key = vi.mocked(authRepo.createSession).mock.calls[0]?.[1]
      ?.signInRequestId
    expect(key).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/
    )
    expect(key).not.toBe("client-chosen-request-id")
    // The request id is still written where it belongs: the audit row's correlation column.
    expect(
      vi.mocked(auditModule.writeAuditEvent).mock.calls[0]?.[1]
    ).toMatchObject({ requestId: "client-chosen-request-id" })
  })

  it("mints a different key for every sign-in, so no two requests can share one", async () => {
    await signIn(mockDb, input("same-header"))
    await signIn(mockDb, input("same-header"))

    const first = vi.mocked(authRepo.createSession).mock.calls[0]?.[1]
      ?.signInRequestId
    const second = vi.mocked(authRepo.createSession).mock.calls[1]?.[1]
      ?.signInRequestId
    expect(first).toBeTruthy()
    expect(second).toBeTruthy()
    expect(second).not.toBe(first)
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
    const [first, second] = vi.mocked(auditModule.writeAuditEvent).mock.calls
    expect(second?.[1]).toMatchObject({ outcome: "failure" })
    // Both attempts carry the same key, which is what makes the second one land where the first did.
    expect(second?.[1].signInRequestId).toBe(first?.[1].signInRequestId)
    expect(second?.[1].signInRequestId).toBeTruthy()
  })
})
