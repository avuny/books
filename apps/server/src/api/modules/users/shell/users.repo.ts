import { and, eq, sql } from "@avuny/db"
import type { Database } from "@avuny/db"
import {
  users,
  userIdentifiers,
  type IdentifierType,
  type User,
} from "@avuny/db"

export interface CreateUserInput {
  name: string
  passwordHash: string
  identifierType: IdentifierType
  identifierValue: string
}

export async function findIdentifier(
  db: Database,
  type: IdentifierType,
  value: string
) {
  const [row] = await db
    .select()
    .from(userIdentifiers)
    .where(
      and(eq(userIdentifiers.type, type), eq(userIdentifiers.value, value))
    )
    .limit(1)
  return row ?? null
}

export async function findIdentifierByValue(
  db: Database,
  normalizedValue: string
) {
  const [row] = await db
    .select()
    .from(userIdentifiers)
    .where(eq(userIdentifiers.value, normalizedValue))
    .limit(1)
  return row ?? null
}

export async function findUserByIdentifier(
  db: Database,
  normalizedValue: string
): Promise<{ user: User; identifier: typeof userIdentifiers.$inferSelect } | null> {
  const identifier = await findIdentifierByValue(db, normalizedValue)
  if (!identifier) return null

  const [user] = await db
    .select()
    .from(users)
    .where(eq(users.id, identifier.userId))
    .limit(1)

  if (!user) return null
  return { user, identifier }
}

export async function findUserById(
  db: Database,
  id: string
): Promise<{
  user: User
  identifiers: (typeof userIdentifiers.$inferSelect)[]
} | null> {
  const [user] = await db.select().from(users).where(eq(users.id, id)).limit(1)
  if (!user) return null

  const identifiers = await db
    .select()
    .from(userIdentifiers)
    .where(eq(userIdentifiers.userId, id))

  return { user, identifiers }
}

export async function createUserWithPrimaryIdentifier(
  db: Database,
  input: CreateUserInput
): Promise<{
  user: User
  identifier: typeof userIdentifiers.$inferSelect
} | null> {
  return await db.transaction(async (tx) => {
    // Check if identifier already exists
    const existing = await findIdentifier(
      tx,
      input.identifierType,
      input.identifierValue
    )
    if (existing) {
      return null
    }

    const [user] = await tx
      .insert(users)
      .values({
        name: input.name,
        passwordHash: input.passwordHash,
        status: "active",
        platformRole: "user",
      })
      .returning()

    if (!user) {
      return null
    }

    const [identifier] = await tx
      .insert(userIdentifiers)
      .values({
        userId: user.id,
        type: input.identifierType,
        value: input.identifierValue,
        isPrimary: true,
        verifiedAt: new Date(),
      })
      .returning()

    if (!identifier) {
      return null
    }

    return { user, identifier }
  })
}

/**
 * Record a sign-in on the user row (#2220).
 *
 * The timestamp is a parameter rather than something this function mints, and that is the whole
 * change: a retried call has to replay the sign-in's own value, not stamp a later one, or the second
 * attempt is a different write from the first and cannot be declared idempotent.
 *
 * The write only ever advances the two columns. `greatest` keeps a captured value from moving either
 * column backwards, so an attempt carrying an older capture that lands after a newer write leaves
 * the newer value in place - whichever order the two land in. `coalesce` covers the first sign-in,
 * where both columns are still null. Both columns move under the same expression, so the sign-in
 * keeps the shape it has today: one sign-in sets both to that sign-in's time.
 */
export async function updateUserLastSignIn(
  db: Database,
  userId: string,
  signedInAt: Date
): Promise<void> {
  await db
    .update(users)
    .set({
      lastSignInAt: sql<Date>`greatest(coalesce(${users.lastSignInAt}, ${signedInAt}), ${signedInAt})`,
      lastActiveAt: sql<Date>`greatest(coalesce(${users.lastActiveAt}, ${signedInAt}), ${signedInAt})`,
    })
    .where(eq(users.id, userId))
}

export async function updateUserLastActive(
  db: Database,
  userId: string
): Promise<void> {
  await db
    .update(users)
    .set({ lastActiveAt: new Date() })
    .where(eq(users.id, userId))
}

/**
 * Updates the user's display name.
 * Returns the updated user row, or null if the user does not exist.
 */
export async function updateUserName(
  db: Database,
  userId: string,
  name: string
): Promise<User | null> {
  const [updated] = await db
    .update(users)
    .set({ name })
    .where(eq(users.id, userId))
    .returning()
  return updated ?? null
}
