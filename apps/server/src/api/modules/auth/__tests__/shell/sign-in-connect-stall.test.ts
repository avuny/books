/**
 * #2220: a stalled connect must cost one retry, not a 500 - and must never duplicate a write.
 *
 * Production answered 500 three times to `POST /api/auth/sign-in` when the Neon connect stalled,
 * and the same stall ended a scheduled sweep. The cure has two halves, and the second one is the
 * one these tests exist for: sign-in writes a session and an audit row, so a retry that re-ran a
 * write that had already succeeded would hand the user two sessions or the audit table two rows.
 *
 * The retry is therefore per statement, and only on a connect-stage failure - the driver's own
 * "Error connecting to database", raised before any SQL is sent. These tests fail if that ever
 * becomes a retry of the whole sequence.
 */
import { beforeEach, describe, expect, it, vi } from "vitest"
import { remainingDbBudgetMs } from "@avuny/db"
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

/** The shape production carried: the driver could not get a connection, and the fetch timed out. */
const connectStall = () =>
  Object.assign(
    new Error(
      "Error connecting to database: The operation was aborted due to timeout"
    ),
    {
      sourceError: { retryable: true, name: "AbortError" },
    }
  )

/** A genuine answer from the server: not a connection problem, and never safe to repeat blindly. */
const queryError = () =>
  Object.assign(new Error('relation "sessions" does not exist'), {
    code: "42P01",
  })

describe("signIn on a stalled connect (#2220)", () => {
  beforeEach(() => {
    // resetAllMocks, not clearAllMocks: a `...Once` implementation left unconsumed by one test
    // would otherwise be spent by the next one, which is exactly how a "second stall" test can
    // pass while testing nothing.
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

  it("retries the session write once, so a stalled connect is a sign-in and not a 500", async () => {
    const landed: string[] = []
    vi.mocked(authRepo.createSession)
      .mockRejectedValueOnce(connectStall())
      .mockImplementationOnce((() => {
        landed.push("sess-1")
        return Promise.resolve({ id: "sess-1" })
      }) as never)

    const result = await signIn(mockDb, input)

    expect(result.success).toBe(true)
    // Two attempts, one session: the stalled attempt never reached the database, so the retry is
    // the only write that landed. Two entries here would mean a duplicated session.
    expect(authRepo.createSession).toHaveBeenCalledTimes(2)
    expect(landed).toEqual(["sess-1"])
  })

  it("does not re-run the session write when a later step stalls", async () => {
    // The session succeeds first time; the audit row stalls at connect and is retried. If the retry
    // ever wrapped the sequence instead of the statement, the session would be written twice.
    const sessions: string[] = []
    vi.mocked(authRepo.createSession).mockImplementation((() => {
      sessions.push("sess-1")
      return Promise.resolve({ id: "sess-1" })
    }) as never)
    const audits: string[] = []
    vi.mocked(auditModule.writeAuditEvent)
      .mockRejectedValueOnce(connectStall())
      .mockImplementationOnce((() => {
        audits.push("auth.sign_in")
        return Promise.resolve(undefined)
      }) as never)

    const result = await signIn(mockDb, input)

    expect(result.success).toBe(true)
    expect(sessions).toEqual(["sess-1"])
    expect(audits).toEqual(["auth.sign_in"])
    expect(authRepo.createSession).toHaveBeenCalledTimes(1)
  })

  it("does not retry a genuine query error, and does not duplicate the session", async () => {
    const sessions: string[] = []
    vi.mocked(authRepo.createSession)
      .mockRejectedValueOnce(queryError())
      .mockImplementationOnce((() => {
        sessions.push("sess-1")
        return Promise.resolve({ id: "sess-1" })
      }) as never)

    await expect(signIn(mockDb, input)).rejects.toThrow(
      'relation "sessions" does not exist'
    )

    // One attempt: a server answer is not a dropped connection, and repeating it would only ask the
    // same question twice.
    expect(authRepo.createSession).toHaveBeenCalledTimes(1)
    expect(sessions).toEqual([])
  })

  it("retries the connect stall at most once, so a second stall is still a failure", async () => {
    vi.mocked(authRepo.createSession).mockRejectedValue(connectStall())

    await expect(signIn(mockDb, input)).rejects.toThrow(
      "Error connecting to database"
    )
    expect(authRepo.createSession).toHaveBeenCalledTimes(2)
  })

  it("runs the whole sign-in inside one request budget", async () => {
    // The budget is the half a per-call ceiling cannot give: six sequential calls share it. Read
    // from inside a repo call, so this asserts the scope is open where the queries actually run.
    let budgetDuringCall: number | undefined
    vi.mocked(authRepo.countFailedSignInsForIdentifier).mockImplementation(
      (() => {
        budgetDuringCall = remainingDbBudgetMs()
        return Promise.resolve(0)
      }) as never
    )

    await signIn(mockDb, input)

    expect(budgetDuringCall).toBeGreaterThan(0)
    // ...and closed again once the request is done.
    expect(remainingDbBudgetMs()).toBeUndefined()
  })
})
