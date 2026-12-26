/**
 * #2223: a sign-in write that is retried after an ambiguous failure leaves one row, not two.
 *
 * #2220 refused to retry the sign-in writes because a connection-level failure does not prove the
 * statement never ran: the request may have been dispatched, executed, and lost on the way back. The
 * cure is not a better reading of the error, it is a key - the sign-in request id - with a unique
 * index behind it, so the second attempt lands where the first one landed.
 *
 * These tests force the ambiguous failure the way production produces it: the statement runs and
 * its **response** is dropped by a wrapper at the call boundary, which then throws a
 * connection-level error. Nothing here reaches into the driver's internals and nothing mocks the
 * constraint - the index under test is the one the migration creates, in the real database.
 */
import { describe, expect, it } from "vitest"
import { randomUUID } from "node:crypto"
import { and, eq, inArray, sql } from "@avuny/db"
import { retryOnceOnConnectionFailure, type Database } from "@avuny/db"
import { auditEvents, sessions } from "@avuny/db"
import { db } from "../../db.js"
import { createTestApp, createUser } from "../../test-support/index.js"
import { writeAuditEvent } from "../audit/index.js"
import { createSession } from "./shell/auth.repo.js"

/**
 * The driver's real stall shape, as measured against the locked `@neondatabase/serverless` 0.10.4
 * with our bounded fetch: a `NeonDbError` with **no SQLSTATE** whose `sourceError` is the
 * `TimeoutError` the deadline raised. Using the measured shape rather than a synthetic `08006` is
 * the point - a synthetic code would have proved the retry against an error production never emits.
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

/**
 * A database whose **first write** executes and then loses its response.
 *
 * Awaiting a write runs it for real, then rejects with a connection-level error - the one case the
 * retry exists for, and the one case a "did the statement run?" check cannot answer. Every later
 * write goes through untouched, so the retry that follows is an ordinary attempt on a healthy
 * connection. Reads are never intercepted: only `insert` is wrapped.
 */
const responseLostOnce = (target: Database): Database => {
  let lossy = true
  const wrap = <T extends object>(query: T): T =>
    new Proxy(query, {
      get(source, key, receiver) {
        const value = Reflect.get(source, key, receiver)
        if (typeof value !== "function") return value
        if (key === "then") {
          return (
            resolve: (result: unknown) => void,
            reject: (error: unknown) => void
          ) => {
            const real = value as (
              onOk: (result: unknown) => void,
              onFail: (error: unknown) => void
            ) => void
            const drop = lossy
            lossy = false
            if (!drop) {
              real.call(source, resolve, reject)
              return
            }
            real.call(source, () => reject(lostConnection()), reject)
          }
        }
        return (...args: unknown[]) =>
          wrap(Reflect.apply(value, source, args) as object)
      },
    })

  return new Proxy(target, {
    get(source, key, receiver) {
      if (key !== "insert") return Reflect.get(source, key, receiver)
      const insert = Reflect.get(source, key, receiver) as (
        table: unknown
      ) => object
      return (table: unknown) => wrap(insert.call(source, table))
    },
  }) as Database
}

const hex = (): string =>
  randomUUID().replaceAll("-", "").padEnd(64, "0").slice(0, 64)

describe(
  "at-most-once for the sign-in rows (#2223)",
  { timeout: 120_000 },
  () => {
    it("leaves one session when a session write is retried after its response is lost", async () => {
      const t = await createTestApp()
      const user = await createUser(t.app)
      const signInRequestId = `req-${randomUUID()}`
      const refreshTokenHash = hex()
      const input = {
        userId: user.id,
        refreshTokenHash,
        platform: "web" as const,
        expiresAt: new Date(Date.now() + 60_000),
        signInRequestId,
      }

      // The wrapper is built once, outside the retried operation: it drops the response of the first
      // write only. The retry is then an ordinary insert that hits the request id's unique index. Both
      // are the same call the auth service makes.
      const lossy = responseLostOnce(db)
      const session = await retryOnceOnConnectionFailure(
        () => createSession(lossy, input),
        { idempotent: true }
      )

      const rows = await db
        .select()
        .from(sessions)
        .where(eq(sessions.signInRequestId, signInRequestId))

      expect(rows).toHaveLength(1)
      expect(session.id).toBe(rows[0]?.id)
      // The row the retry reconciled to is the row this sign-in's refresh token hashes to, so the
      // client ends up with one session and one live token rather than two sessions and one token.
      expect(rows[0]?.refreshTokenHash).toBe(refreshTokenHash)
      expect(rows[0]?.userId).toBe(user.id)
    })

    it("leaves one auth.sign_in row when an audit write is retried after its response is lost", async () => {
      const t = await createTestApp()
      const user = await createUser(t.app)
      const signInRequestId = `req-${randomUUID()}`

      const lossy = responseLostOnce(db)
      await retryOnceOnConnectionFailure(
        () =>
          writeAuditEvent(lossy, {
            eventType: "auth.sign_in",
            outcome: "success",
            subjectUserId: user.id,
            requestId: signInRequestId,
            signInRequestId,
            metadata: { platform: "web" },
          }),
        { idempotent: true }
      )

      const rows = await db
        .select({ id: auditEvents.id })
        .from(auditEvents)
        .where(
          and(
            eq(auditEvents.eventType, "auth.sign_in"),
            eq(auditEvents.signInRequestId, signInRequestId)
          )
        )

      expect(rows).toHaveLength(1)
    })

    it("never hands one user's session to another user presenting the same key", async () => {
      // The duplicate branch is the only place a key can return a row, so it is the only place a
      // cross-user collision could matter. The key is minted server-side (asserted in the unit
      // suite), and this is the belt to that brace: if a key ever does arrive that belongs to someone
      // else's session, the insert's violation stands and nothing is returned.
      const t = await createTestApp()
      const owner = await createUser(t.app)
      const other = await createUser(t.app)
      const key = `req-${randomUUID()}`
      const base = {
        platform: "web" as const,
        expiresAt: new Date(Date.now() + 60_000),
      }

      const ownersSession = await createSession(db, {
        ...base,
        userId: owner.id,
        refreshTokenHash: hex(),
        signInRequestId: key,
      })

      await expect(
        createSession(db, {
          ...base,
          userId: other.id,
          refreshTokenHash: hex(),
          signInRequestId: key,
        })
      ).rejects.toMatchObject({ code: "23505" })

      const rows = await db
        .select()
        .from(sessions)
        .where(eq(sessions.signInRequestId, key))
      expect(rows).toHaveLength(1)
      expect(rows[0]?.id).toBe(ownersSession.id)
      expect(rows[0]?.userId).toBe(owner.id)
      // ...and the second user got nothing under that key. The count is scoped to the key on
      // purpose: signing up creates a session of its own, so an absolute count for the user would
      // be asserting the sign-up flow rather than this one.
      const others = await db
        .select({ count: sql<number>`count(*)::int` })
        .from(sessions)
        .where(
          and(eq(sessions.userId, other.id), eq(sessions.signInRequestId, key))
        )
      expect(others[0]?.count).toBe(0)
    })

    it("still creates a session per request, so the guarantee is per sign-in and not per user", async () => {
      const t = await createTestApp()
      const user = await createUser(t.app)
      const base = {
        userId: user.id,
        platform: "web" as const,
        expiresAt: new Date(Date.now() + 60_000),
      }

      const firstKey = `req-${randomUUID()}`
      const secondKey = `req-${randomUUID()}`
      const first = await createSession(db, {
        ...base,
        refreshTokenHash: hex(),
        signInRequestId: firstKey,
      })
      const second = await createSession(db, {
        ...base,
        refreshTokenHash: hex(),
        signInRequestId: secondKey,
      })

      expect(second.id).not.toBe(first.id)
      // Scoped to the two keys: the user already has a session from signing up, which is the sign-up
      // flow's business and not this guarantee's.
      const rows = await db
        .select({ count: sql<number>`count(*)::int` })
        .from(sessions)
        .where(inArray(sessions.signInRequestId, [firstKey, secondKey]))
      expect(rows[0]?.count).toBe(2)
    })
  }
)
