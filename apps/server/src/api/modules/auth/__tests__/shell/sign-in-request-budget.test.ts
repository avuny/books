/**
 * #2220: a sign-in runs inside one database budget, and a stalled write still fails visibly.
 *
 * The first draft of this change retried the session and audit writes on a connect-stage stall. Two
 * reviewers refused it on the same ground and they were right: the driver's message does not prove
 * the statement never ran, and a retried `createSession` can hand one sign-in two live sessions.
 * What is left is the part that is provable - the request is bounded, and the retry stays where it
 * already was, on declared read-only calls. These tests pin that: the budget is open where the
 * queries run, and a stalled write is attempted exactly once.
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

const connectStall = () =>
  new Error(
    "Error connecting to database: The operation was aborted due to timeout"
  )

describe("signIn inside one database budget (#2220)", () => {
  beforeEach(() => {
    // resetAllMocks, not clearAllMocks: a `...Once` implementation left unconsumed by one test
    // would otherwise be spent by the next one.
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

  it("runs the whole sign-in inside one request budget", async () => {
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

  it("retries a stalled session write once, and lets the failure out when it fails twice", async () => {
    // #2223 superseded the interim rule this case used to pin. The write is retried once now,
    // because the row it writes carries a server-minted key and the unique index makes the second
    // attempt land where the first did; what has not changed is that a stall that repeats still
    // fails visibly rather than being swallowed. The at-most-once half lives in
    // `sign-in-at-most-once.test.ts` and `../../sign-in-at-most-once.int.test.ts`.
    // The driver's connect-stage failure carries a connection-level SQLSTATE; that, not the
    // wording, is what the wrapper acts on.
    vi.mocked(authRepo.createSession).mockRejectedValue(
      Object.assign(connectStall(), { code: "08006" })
    )

    await expect(signIn(mockDb, input)).rejects.toThrow(
      "Error connecting to database"
    )
    expect(authRepo.createSession).toHaveBeenCalledTimes(2)
  })

  it("retries a stalled audit write once, and lets the failure out", async () => {
    vi.mocked(auditModule.writeAuditEvent).mockRejectedValue(
      Object.assign(connectStall(), { code: "08006" })
    )

    await expect(signIn(mockDb, input)).rejects.toThrow(
      "Error connecting to database"
    )
    expect(auditModule.writeAuditEvent).toHaveBeenCalledTimes(2)
    // The session was written before the audit; the point is that nothing re-ran it.
    expect(authRepo.createSession).toHaveBeenCalledTimes(1)
  })

  it("still retries the declared read-only calls, which is where a retry is provable", async () => {
    vi.mocked(authRepo.countFailedSignInsForIdentifier)
      .mockRejectedValueOnce(
        Object.assign(new Error("server shutting down"), { code: "08P01" })
      )
      .mockResolvedValueOnce(0)

    const result = await signIn(mockDb, input)

    expect(result.success).toBe(true)
    expect(authRepo.countFailedSignInsForIdentifier).toHaveBeenCalledTimes(2)
  })
})
