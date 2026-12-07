/**
 * Keyset pagination cursors, shared by the platform lists (PA-R13).
 *
 * A cursor is `base64url(<ISO timestamp>|<uuid>)`. Both halves are checked on the way back in: the
 * timestamp has to parse, and the id has to look like a uuid because it is compared against a uuid
 * column. A hand-edited or stale cursor that decodes to something else must come back as the 422
 * both lists promise, not reach Postgres and surface as a query error.
 *
 * This was three copies of the same twelve lines, which is how the uuid check went missing from two
 * of them (#876). One copy is the fix for that class, not only for those two lists.
 */
const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export const encodeKeysetCursor = (createdAt: Date, id: string): string =>
  Buffer.from(`${createdAt.toISOString()}|${id}`).toString("base64url")

/** The cursor we minted, or null when it is not one. */
export const decodeKeysetCursor = (
  cursor: string
): { createdAt: Date; id: string } | null => {
  try {
    const [ts, id] = Buffer.from(cursor, "base64url").toString().split("|")
    const createdAt = new Date(ts ?? "")
    if (!id || !UUID_RE.test(id) || Number.isNaN(createdAt.getTime()))
      return null
    return { createdAt, id }
  } catch {
    return null
  }
}
