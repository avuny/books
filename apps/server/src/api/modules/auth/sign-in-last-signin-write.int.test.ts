/**
 * #2220: the last-sign-in write is monotone, so repeating it cannot move the row backwards.
 *
 * The retry only becomes safe once the value it writes is the sign-in's own captured timestamp and
 * the write can never regress either column. These tests run the repository function against the real
 * database, because that is where both properties live: `greatest(coalesce(...))` is SQL, and a unit
 * test with a mocked query builder would assert the mock rather than the statement.
 *
 * The service half - that the sign-in actually retries this write and replays one value - is in
 * `__tests__/shell/sign-in-last-write.test.ts`.
 */
import { describe, expect, it } from "vitest"
import { eq } from "@avuny/db"
import { users } from "@avuny/db"
import { db } from "../../db.js"
import { createTestApp, createUser } from "../../test-support/index.js"
import { updateUserLastSignIn } from "../users/index.js"

const readRow = async (userId: string) => {
  const [row] = await db
    .select({
      lastSignInAt: users.lastSignInAt,
      lastActiveAt: users.lastActiveAt,
    })
    .from(users)
    .where(eq(users.id, userId))
  return row
}

describe("the last-sign-in write only advances the row (#2220)", () => {
  it("sets both columns from the captured value on the first sign-in", async () => {
    const t = await createTestApp()
    const user = await createUser(t.app)
    const captured = new Date(Date.now() - 5_000)

    await updateUserLastSignIn(db, user.id, captured)

    const row = await readRow(user.id)
    expect(row?.lastSignInAt?.getTime()).toBe(captured.getTime())
    expect(row?.lastActiveAt?.getTime()).toBe(captured.getTime())
  })

  it("replays the same value on a retry instead of stamping a later one", async () => {
    const t = await createTestApp()
    const user = await createUser(t.app)
    const captured = new Date(Date.now() - 5_000)

    await updateUserLastSignIn(db, user.id, captured)
    // The retry runs after the first attempt's response was lost, so real time has moved on. What it
    // writes must not: the value belongs to the sign-in, not to the moment of the second attempt.
    await updateUserLastSignIn(db, user.id, captured)

    const row = await readRow(user.id)
    expect(row?.lastSignInAt?.getTime()).toBe(captured.getTime())
    expect(row?.lastActiveAt?.getTime()).toBe(captured.getTime())
  })

  it("cannot move a newer value backwards when an older capture lands late", async () => {
    const t = await createTestApp()
    const user = await createUser(t.app)
    const newer = new Date(Date.now() - 1_000)
    const older = new Date(newer.getTime() - 60_000)

    await updateUserLastSignIn(db, user.id, newer)
    // The out-of-order case: a retry carrying the older capture arrives after the newer write.
    await updateUserLastSignIn(db, user.id, older)

    const row = await readRow(user.id)
    expect(row?.lastSignInAt?.getTime()).toBe(newer.getTime())
    expect(row?.lastActiveAt?.getTime()).toBe(newer.getTime())
  })

  it("keeps a value that another writer already moved past the capture", async () => {
    const t = await createTestApp()
    const user = await createUser(t.app)
    // `updateUserLastActive` writes the same column from a different path; a sign-in capture that is
    // older than that write must not undo it.
    const activeAt = new Date(Date.now() - 500)
    await db
      .update(users)
      .set({ lastActiveAt: activeAt })
      .where(eq(users.id, user.id))
    const captured = new Date(activeAt.getTime() - 30_000)

    await updateUserLastSignIn(db, user.id, captured)

    const row = await readRow(user.id)
    expect(row?.lastActiveAt?.getTime()).toBe(activeAt.getTime())
    expect(row?.lastSignInAt?.getTime()).toBe(captured.getTime())
  })
})
