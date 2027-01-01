import { randomUUID } from "node:crypto"
import { ok, fail, type Result } from "@avuny/utils"
import {
  retryOnceOnConnectionFailure,
  runWithDbRequestDeadline,
  type Database,
} from "@avuny/db"
import {
  AuthErrorCode,
  OtpErrorCode,
  type AuthResponseSchema,
  type RefreshResponseSchema,
} from "@avuny/contracts"
import { type z } from "@avuny/zod"
import { config } from "../../../config.js"
import { writeAuditEvent, computeIdentifierHmac } from "../../audit/index.js"
import { consumeVerificationProof } from "../../otp/index.js"
import { getMessageSender } from "../../messaging/index.js"
import { scheduleBackground } from "../../../background-runner.js"
import {
  createUser,
  findUserById,
  findUserByIdentifier,
  normalizeIdentifier,
  updateUserLastSignIn,
  updateUserLastActive,
  hashPassword,
  verifyPassword,
  verifyDummyPassword,
  needsRehash,
  validatePassword,
} from "../../users/index.js"
import {
  signAccessToken,
  generateRefreshToken,
  hashRefreshToken,
} from "../core/auth.crypto.js"
import {
  createSession,
  rotateSession,
  revokeSession,
  findSessionById,
  findSessionByPreviousRefreshHash,
  countFailedSignInsForIdentifier,
  countFailedSignInsForIp,
  findActiveSessionsForUser,
  revokeAllSessionsExcept,
  revokeAllSessionsForUser,
  updateUserPassword,
} from "./auth.repo.js"

/**
 * A sign-in write, retried once on a connection-level failure, because the row it writes carries
 * the sign-in's own idempotency key (#2223).
 *
 * The key is minted by `signIn` itself - see `signInWithinBudget` - and is never read from the
 * request, so every sign-in has one and no caller can choose it. That is what makes declaring
 * `idempotent` true here rather than hopeful: the row's unique index turns a second attempt into the
 * first attempt's row instead of a second row.
 */
const retrySignInWrite = <T>(operation: () => Promise<T>): Promise<T> =>
  retryOnceOnConnectionFailure(operation, { idempotent: true })

export type AuthResponse = z.infer<typeof AuthResponseSchema>
export type RefreshResponse = z.infer<typeof RefreshResponseSchema>

export interface SignUpInput {
  identifier: string
  name: string
  password: string
  verificationToken: string
  platform: "web" | "mobile"
  ipAddress?: string
  userAgent?: string
  deviceName?: string
  requestId?: string
}

export interface AuthSuccessData {
  authResponse: AuthResponse
  rawRefreshToken: string
}

export type SignUpErrorCode =
  | typeof AuthErrorCode.INVALID_CREDENTIALS
  | typeof AuthErrorCode.WEAK_PASSWORD
  | typeof AuthErrorCode.INVALID_IDENTIFIER_TYPE

export type SignInErrorCode =
  | typeof AuthErrorCode.INVALID_CREDENTIALS
  | typeof AuthErrorCode.ACCOUNT_SUSPENDED
  | typeof AuthErrorCode.TOO_MANY_ATTEMPTS

export type RefreshErrorCode =
  | typeof AuthErrorCode.REFRESH_TOKEN_INVALID
  | typeof AuthErrorCode.REFRESH_TOKEN_REUSED
  | typeof AuthErrorCode.INVALID_CREDENTIALS

export async function signUp(
  db: Database,
  input: SignUpInput
): Promise<Result<AuthSuccessData, SignUpErrorCode>> {
  const normalized = normalizeIdentifier(input.identifier)

  // 1. Consume verification proof (D8)
  const proofResult = await consumeVerificationProof(db, {
    verificationToken: input.verificationToken,
    expectedPurpose: "SIGN_UP",
    expectedIdentifier: normalized,
  })

  if (!proofResult.success) {
    return fail({
      error: AuthErrorCode.INVALID_CREDENTIALS,
      msg: "Verification code or token is invalid",
    })
  }

  // 2. Create user with primary identifier
  const userResult = await createUser(db, {
    name: input.name,
    password: input.password,
    identifier: normalized,
  })

  if (!userResult.success) {
    return fail({
      error: AuthErrorCode.INVALID_CREDENTIALS,
      msg: userResult.msg || "Failed to create user",
    })
  }

  const { user, identifier } = userResult.data

  // 3. Issue session and tokens (D4, D5)
  const refreshToken = generateRefreshToken()
  const refreshTokenHash = hashRefreshToken(refreshToken)
  const expiresAt = new Date(
    Date.now() +
      Math.min(config.REFRESH_TOKEN_TTL, config.SESSION_ABSOLUTE_TTL) * 1000
  )

  const session = await createSession(db, {
    userId: user.id,
    refreshTokenHash,
    platform: input.platform,
    ipAddress: input.ipAddress,
    userAgent: input.userAgent,
    deviceName: input.deviceName,
    expiresAt,
  })

  const { accessToken, accessTokenExpiresAt } = signAccessToken({
    sub: user.id,
    sid: session.id,
  })

  const identifierHmac = computeIdentifierHmac(normalized)

  // 4. Write audit event
  await writeAuditEvent(db, {
    eventType: "auth.sign_up",
    outcome: "success",
    subjectUserId: user.id,
    sessionId: session.id,
    ipAddress: input.ipAddress,
    userAgent: input.userAgent,
    requestId: input.requestId,
    identifierHmac,
    metadata: { platform: input.platform },
  })

  return ok({
    data: {
      authResponse: {
        user: {
          id: user.id,
          name: user.name,
          identifier: identifier.value,
          identifierType: identifier.type,
          avatarUrl: null,
          platformRole: user.platformRole,
        },
        tokens: {
          accessToken,
          accessTokenExpiresAt,
          ...(input.platform === "mobile" ? { refreshToken } : {}),
        },
      },
      rawRefreshToken: refreshToken,
    },
    msg: "Sign up successful",
  })
}

export interface SignInInput {
  identifier: string
  password: string
  platform: "web" | "mobile"
  ipAddress?: string
  userAgent?: string
  deviceName?: string
  requestId?: string
}

export async function signIn(
  db: Database,
  input: SignInInput
): Promise<Result<AuthSuccessData, SignInErrorCode>> {
  // One budget for the whole sign-in (#2220). Six round trips run in sequence here, so a per-call
  // ceiling alone lets the request outlive the platform's wall limit; the budget bounds all six
  // together.
  //
  // Writes are now retried as well (#2223), and only because they can be: each write below either
  // repeats harmlessly on its own (the last-sign-in timestamp) or carries the request id as an
  // idempotency key, whose unique index makes the second attempt land where the first one landed.
  // A retry costs at most one more per-call ceiling, and `perCallCeilingMs` caps every call at half
  // the budget - so a stall at the ceiling still leaves a full ceiling for its retry, and a write
  // made late in the request gets a shorter ceiling with a shorter retry behind it. The bound is
  // unchanged at 8 000 ms worst case; a retry that finds the budget spent fails at once instead of
  // starting a round trip the request cannot afford.
  return runWithDbRequestDeadline(() => signInWithinBudget(db, input))
}

async function signInWithinBudget(
  db: Database,
  input: SignInInput
): Promise<Result<AuthSuccessData, SignInErrorCode>> {
  const normalized = normalizeIdentifier(input.identifier)
  const identifierHmac = computeIdentifierHmac(normalized)
  const now = Date.now()
  // One timestamp for this sign-in (#2220), captured before any write so a retried last-sign-in
  // write replays it rather than minting a later one.
  const signedInAt = new Date(now)

  // The idempotency key for every row this sign-in writes (#2223), minted here and nowhere else.
  //
  // It is deliberately NOT the request id. `requestId()` accepts a client's `X-Request-Id` header
  // (hono 4.13: any value up to 255 chars matching [\w\-=]), so a key taken from it would be a value
  // a caller chooses - and a caller-chosen key on a fetch-and-return path is a session-reuse
  // primitive: present a key that already has a session and the duplicate branch hands that session
  // back. A server-minted UUID cannot be aimed at another sign-in, and the retry it exists for runs
  // in this process, so one value covers every attempt of this request. The request id stays what it
  // was: the correlation id written to `audit_events.request_id`.
  const signInRequestId = randomUUID()

  // 1. Postgres-backed sign-in throttling (D10)
  // The reads before any write are declared read-only (#1734): a connection dropped under one of
  // them is retried once, so it is not a failed sign-in. The writes below declare `idempotent`
  // instead, because each one carries `signInRequestId` or is idempotent on its own shape (#2223).
  const windowStart = new Date(now - config.SIGNIN_THROTTLE_WINDOW * 1000)
  const failedByIdentifier = await retryOnceOnConnectionFailure(
    () => countFailedSignInsForIdentifier(db, identifierHmac, windowStart),
    { readOnly: true }
  )
  const ipAddress = input.ipAddress
  const failedByIp = ipAddress
    ? await retryOnceOnConnectionFailure(
        () => countFailedSignInsForIp(db, ipAddress, windowStart),
        { readOnly: true }
      )
    : 0

  if (
    failedByIdentifier >= config.SIGNIN_MAX_FAILURES_PER_IDENTIFIER ||
    failedByIp >= config.SIGNIN_MAX_FAILURES_PER_IP
  ) {
    return fail({
      error: AuthErrorCode.TOO_MANY_ATTEMPTS,
      msg: "Too many failed attempts. Please try again later.",
    })
  }

  // 2. Find user by identifier (read-only, retried once on a dropped connection as above)
  const found = await retryOnceOnConnectionFailure(
    () => findUserByIdentifier(db, normalized),
    { readOnly: true }
  )
  if (!found) {
    await verifyDummyPassword(input.password)
    await retrySignInWrite(() =>
      writeAuditEvent(db, {
        eventType: "auth.sign_in",
        outcome: "failure",
        ipAddress: input.ipAddress,
        userAgent: input.userAgent,
        requestId: input.requestId,
        signInRequestId,
        identifierHmac,
        metadata: { reason: "not_found" },
      })
    )
    return fail({
      error: AuthErrorCode.INVALID_CREDENTIALS,
      msg: "Invalid credentials",
    })
  }

  // 3. Verify password
  const isMatch = await verifyPassword(input.password, found.user.passwordHash)
  if (!isMatch) {
    await retrySignInWrite(() =>
      writeAuditEvent(db, {
        eventType: "auth.sign_in",
        outcome: "failure",
        subjectUserId: found.user.id,
        ipAddress: input.ipAddress,
        userAgent: input.userAgent,
        requestId: input.requestId,
        signInRequestId,
        identifierHmac,
        metadata: { reason: "wrong_password" },
      })
    )
    return fail({
      error: AuthErrorCode.INVALID_CREDENTIALS,
      msg: "Invalid credentials",
    })
  }

  // 4. Check account suspension (D9: returned only after correct password)
  if (found.user.status === "suspended") {
    await retrySignInWrite(() =>
      writeAuditEvent(db, {
        eventType: "auth.sign_in",
        outcome: "failure",
        subjectUserId: found.user.id,
        ipAddress: input.ipAddress,
        userAgent: input.userAgent,
        requestId: input.requestId,
        signInRequestId,
        identifierHmac,
        metadata: { reason: "suspended" },
      })
    )
    return fail({
      error: AuthErrorCode.ACCOUNT_SUSPENDED,
      msg: "Account is suspended",
    })
  }

  // 4b. Migrate a legacy bcrypt hash to PBKDF2 (#1641; best effort, never blocks sign-in)
  if (needsRehash(found.user.passwordHash)) {
    try {
      await updateUserPassword(
        db,
        found.user.id,
        await hashPassword(input.password)
      )
    } catch {
      // keep the old hash; try again on the next sign-in
    }
  }

  // 5. Update last sign-in, now retried like the other sign-in writes (#2220).
  //
  // #2223 left this one out for a reason that was true of the repository at the time: it minted its
  // own timestamp per call and wrote it unconditionally, so a second attempt stamped a later time
  // over whatever was there. Both halves are fixed at the repository instead of being worked around
  // here - the value is captured once per sign-in, below, and the write only advances the row - so
  // the retry replays this sign-in's own timestamp and can never move either column backwards.
  await retrySignInWrite(() =>
    updateUserLastSignIn(db, found.user.id, signedInAt)
  )

  // 6. Create session and tokens
  const refreshToken = generateRefreshToken()
  const refreshTokenHash = hashRefreshToken(refreshToken)
  const expiresAt = new Date(
    now + Math.min(config.REFRESH_TOKEN_TTL, config.SESSION_ABSOLUTE_TTL) * 1000
  )

  // The refresh token is generated once, before the write, so a retried write reconciles to the row
  // this same token hashes to: the client ends up with one session and one live token (#2223).
  const session = await retrySignInWrite(() =>
    createSession(db, {
      userId: found.user.id,
      refreshTokenHash,
      platform: input.platform,
      ipAddress: input.ipAddress,
      userAgent: input.userAgent,
      deviceName: input.deviceName,
      expiresAt,
      signInRequestId,
    })
  )

  const { accessToken, accessTokenExpiresAt } = signAccessToken({
    sub: found.user.id,
    sid: session.id,
  })

  // 7. Write audit event
  await retrySignInWrite(() =>
    writeAuditEvent(db, {
      eventType: "auth.sign_in",
      outcome: "success",
      subjectUserId: found.user.id,
      sessionId: session.id,
      ipAddress: input.ipAddress,
      userAgent: input.userAgent,
      requestId: input.requestId,
      signInRequestId,
      identifierHmac,
      metadata: { platform: input.platform },
    })
  )

  return ok({
    data: {
      authResponse: {
        user: {
          id: found.user.id,
          name: found.user.name,
          identifier: found.identifier.value,
          identifierType: found.identifier.type,
          avatarUrl: null,
          platformRole: found.user.platformRole,
        },
        tokens: {
          accessToken,
          accessTokenExpiresAt,
          ...(input.platform === "mobile" ? { refreshToken } : {}),
        },
      },
      rawRefreshToken: refreshToken,
    },
    msg: "Sign in successful",
  })
}

export interface RefreshInput {
  presentedToken: string
  ipAddress?: string
  userAgent?: string
  requestId?: string
}

export interface RefreshSuccessData {
  refreshResponse: RefreshResponse
  rawRefreshToken: string
  platform: "web" | "mobile"
}

export async function refresh(
  db: Database,
  input: RefreshInput
): Promise<Result<RefreshSuccessData, RefreshErrorCode>> {
  const currentHash = hashRefreshToken(input.presentedToken)
  const newRefreshToken = generateRefreshToken()
  const newHash = hashRefreshToken(newRefreshToken)

  // Atomic rotation with absolute cap enforcement (D4)
  const rotated = await rotateSession(db, {
    currentHash,
    newHash,
    ttlSeconds: config.REFRESH_TOKEN_TTL,
    absoluteTtlSeconds: config.SESSION_ABSOLUTE_TTL,
  })

  if (rotated) {
    await updateUserLastActive(db, rotated.userId)

    const { accessToken, accessTokenExpiresAt } = signAccessToken({
      sub: rotated.userId,
      sid: rotated.id,
    })

    return ok({
      data: {
        refreshResponse: {
          tokens: {
            accessToken,
            accessTokenExpiresAt,
            ...(rotated.platform === "mobile"
              ? { refreshToken: newRefreshToken }
              : {}),
          },
        },
        rawRefreshToken: newRefreshToken,
        platform: rotated.platform,
      },
      msg: "Token refreshed successfully",
    })
  }

  // If rotation failed, check reuse detection (D4)
  const reusedSession = await findSessionByPreviousRefreshHash(db, currentHash)
  if (reusedSession) {
    await revokeSession(db, reusedSession.id, "reuse_detected")
    await writeAuditEvent(db, {
      eventType: "auth.refresh_reuse_detected",
      outcome: "failure",
      subjectUserId: reusedSession.userId,
      sessionId: reusedSession.id,
      ipAddress: input.ipAddress,
      userAgent: input.userAgent,
      requestId: input.requestId,
      metadata: { platform: reusedSession.platform },
    })

    return fail({
      error: AuthErrorCode.REFRESH_TOKEN_REUSED,
      msg: "Refresh token reuse detected; session revoked",
    })
  }

  return fail({
    error: AuthErrorCode.REFRESH_TOKEN_INVALID,
    msg: "Invalid or expired session",
  })
}

export interface SignOutInput {
  sessionId: string
  userId: string
  ipAddress?: string
  userAgent?: string
  requestId?: string
}

export async function signOut(
  db: Database,
  input: SignOutInput
): Promise<Result<void, AuthErrorCode>> {
  await revokeSession(db, input.sessionId, "sign_out")

  await writeAuditEvent(db, {
    eventType: "auth.sign_out",
    outcome: "success",
    subjectUserId: input.userId,
    sessionId: input.sessionId,
    ipAddress: input.ipAddress,
    userAgent: input.userAgent,
    requestId: input.requestId,
  })

  return ok({
    data: undefined,
    msg: "Signed out successfully",
  })
}

// ── Slice 2: Security ────────────────────────────────────────────────────────

export interface ChangePasswordInput {
  userId: string
  currentSessionId: string
  currentPassword: string
  newPassword: string
  ipAddress?: string
  userAgent?: string
  requestId?: string
}

export type ChangePasswordErrorCode =
  | typeof AuthErrorCode.INVALID_CURRENT_PASSWORD
  | typeof AuthErrorCode.WEAK_PASSWORD

export async function changePassword(
  db: Database,
  input: ChangePasswordInput
): Promise<Result<void, ChangePasswordErrorCode>> {
  // Validate new password rules (8 chars, 72 bytes)
  const validationError = validatePassword(input.newPassword)
  if (validationError) {
    return fail({
      error: AuthErrorCode.WEAK_PASSWORD,
      msg: validationError,
    })
  }

  const userRecord = await findUserById(db, input.userId)
  if (!userRecord) {
    return fail({
      error: AuthErrorCode.INVALID_CURRENT_PASSWORD,
      msg: "Invalid user",
    })
  }

  const isCurrentValid = await verifyPassword(
    input.currentPassword,
    userRecord.user.passwordHash
  )
  if (!isCurrentValid) {
    await writeAuditEvent(db, {
      eventType: "auth.password_changed",
      outcome: "failure",
      subjectUserId: input.userId,
      sessionId: input.currentSessionId,
      ipAddress: input.ipAddress,
      userAgent: input.userAgent,
      requestId: input.requestId,
      metadata: { reason: "invalid_current_password" },
    })

    return fail({
      error: AuthErrorCode.INVALID_CURRENT_PASSWORD,
      msg: "Current password incorrect",
    })
  }

  const newHash = await hashPassword(input.newPassword)
  await updateUserPassword(db, input.userId, newHash)

  // Revoke every other session with reason password_changed (D4, Slice 2)
  await revokeAllSessionsExcept(
    db,
    input.userId,
    input.currentSessionId,
    "password_changed"
  )

  await writeAuditEvent(db, {
    eventType: "auth.password_changed",
    outcome: "success",
    subjectUserId: input.userId,
    sessionId: input.currentSessionId,
    ipAddress: input.ipAddress,
    userAgent: input.userAgent,
    requestId: input.requestId,
  })

  return ok({
    data: undefined,
    msg: "Password changed successfully",
  })
}

export interface SignOutAllInput {
  userId: string
  sessionId?: string
  ipAddress?: string
  userAgent?: string
  requestId?: string
}

export async function signOutAll(
  db: Database,
  input: SignOutAllInput
): Promise<Result<void, AuthErrorCode>> {
  await revokeAllSessionsForUser(db, input.userId, "sign_out_all")

  await writeAuditEvent(db, {
    eventType: "auth.sign_out",
    outcome: "success",
    subjectUserId: input.userId,
    sessionId: input.sessionId,
    ipAddress: input.ipAddress,
    userAgent: input.userAgent,
    requestId: input.requestId,
    metadata: { allDevices: true },
  })

  return ok({
    data: undefined,
    msg: "Signed out of all devices",
  })
}

export interface SessionItemOutput {
  id: string
  platform: "web" | "mobile"
  deviceName: string | null
  ipAddress: string | null
  createdAt: string
  lastUsedAt: string
  current: boolean
}

export async function listSessions(
  db: Database,
  input: { userId: string; currentSessionId: string }
): Promise<SessionItemOutput[]> {
  const sessionRows = await findActiveSessionsForUser(db, input.userId)

  return sessionRows.map((s) => ({
    id: s.id,
    platform: s.platform,
    deviceName: s.deviceName ?? null,
    ipAddress: s.ipAddress ? String(s.ipAddress) : null,
    createdAt: s.createdAt.toISOString(),
    lastUsedAt: s.lastUsedAt.toISOString(),
    current: s.id === input.currentSessionId,
  }))
}

export interface RevokeUserSessionInput {
  userId: string
  targetSessionId: string
  currentSessionId?: string
  ipAddress?: string
  userAgent?: string
  requestId?: string
}

export async function revokeUserSession(
  db: Database,
  input: RevokeUserSessionInput
): Promise<Result<void, typeof AuthErrorCode.SESSION_NOT_FOUND>> {
  const session = await findSessionById(db, input.targetSessionId)
  if (
    !session ||
    session.userId !== input.userId ||
    session.revokedAt !== null ||
    session.expiresAt <= new Date()
  ) {
    return fail({
      error: AuthErrorCode.SESSION_NOT_FOUND,
      msg: "Session not found",
    })
  }

  await revokeSession(db, input.targetSessionId, "sign_out")

  await writeAuditEvent(db, {
    eventType: "session.revoked",
    outcome: "success",
    subjectUserId: input.userId,
    sessionId: input.targetSessionId,
    ipAddress: input.ipAddress,
    userAgent: input.userAgent,
    requestId: input.requestId,
  })

  return ok({
    data: undefined,
    msg: "Session revoked successfully",
  })
}

export interface ResetPasswordInput {
  verificationToken: string
  newPassword: string
  ipAddress?: string
  userAgent?: string
  requestId?: string
}

export type ResetPasswordErrorCode =
  | typeof OtpErrorCode.VERIFICATION_TOKEN_INVALID
  | typeof AuthErrorCode.WEAK_PASSWORD

export async function resetPassword(
  db: Database,
  input: ResetPasswordInput
): Promise<Result<void, ResetPasswordErrorCode>> {
  // 1. Validate password rules (D6)
  const passwordError = validatePassword(input.newPassword)
  if (passwordError) {
    return fail({
      error: AuthErrorCode.WEAK_PASSWORD,
      msg: passwordError,
    })
  }

  // 2. Consume verification proof (D8)
  const proofResult = await consumeVerificationProof(db, {
    verificationToken: input.verificationToken,
    expectedPurpose: "FORGET_PASSWORD",
  })

  if (!proofResult.success) {
    return fail({
      error: OtpErrorCode.VERIFICATION_TOKEN_INVALID,
      msg: proofResult.msg,
    })
  }

  const claims = proofResult.data

  // 3. Resolve user (from sub or identifier)
  let user = claims.sub ? (await findUserById(db, claims.sub))?.user : null
  if (!user) {
    const byIdentifier = await findUserByIdentifier(db, claims.identifier)
    user = byIdentifier?.user ?? null
  }

  if (!user) {
    return fail({
      error: OtpErrorCode.VERIFICATION_TOKEN_INVALID,
      msg: "User not found for this verification token",
    })
  }

  // 4. Update password hash
  const newHash = await hashPassword(input.newPassword)
  await updateUserPassword(db, user.id, newHash)

  // 5. Revoke ALL sessions with reason password_reset (Slice 3, D4)
  await revokeAllSessionsForUser(db, user.id, "password_reset")

  // 6. Audit event
  const identifierHmac = computeIdentifierHmac(claims.identifier)
  await writeAuditEvent(db, {
    eventType: "auth.password_reset_completed",
    outcome: "success",
    subjectUserId: user.id,
    ipAddress: input.ipAddress,
    userAgent: input.userAgent,
    requestId: input.requestId,
    identifierHmac,
  })

  // 7. Security notice (fire-and-forget side effect, AC-3)
  const fullUser = await findUserById(db, user.id)
  const noticeTarget =
    fullUser?.identifiers.find(
      (i) =>
        i.isPrimary &&
        (i.type === "email" || i.type === "phone") &&
        i.verifiedAt !== null
    ) ??
    fullUser?.identifiers.find(
      (i) => (i.type === "email" || i.type === "phone") && i.verifiedAt !== null
    )

  if (noticeTarget) {
    const sender = getMessageSender()
    scheduleBackground(async () => {
      await sender.sendSecurityNotice?.({
        to: noticeTarget.value,
        type: noticeTarget.type as "email" | "phone",
        event: "password_reset",
      })
    })
  }

  return ok({
    data: undefined,
    msg: "Password reset successfully",
  })
}
