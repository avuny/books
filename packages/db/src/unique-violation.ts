/**
 * Telling "the row is already there" apart from a real write failure (#2223).
 *
 * `#2220` refused to retry a write because a connection-level failure does not prove the statement
 * never ran. `#2223` makes the sign-in writes safe to retry by giving them an idempotency key, and
 * that makes a unique violation on the key's index the *success* case of a retry: the earlier
 * attempt committed and its response was lost, which is exactly the ambiguity the retry exists for.
 * Absorbing it needs the violation identified by index name, not by code alone - `23505` also
 * arrives from `sessions_refresh_token_hash_uidx`, and a duplicate refresh-token hash is a real
 * fault that must keep failing loudly.
 */

/** PostgreSQL's SQLSTATE for a unique violation. */
export const UNIQUE_VIOLATION_CODE = "23505"

type ViolationShape = {
  code?: unknown
  constraint?: unknown
  message?: unknown
  detail?: unknown
  cause?: unknown
}

/**
 * Whether `error` is a unique violation, and - when `indexName` is given - one raised by that index.
 *
 * The index name is matched against the driver's `constraint` field first, then the message and
 * detail, because a pooled or wrapped driver can drop `constraint` while still naming the index in
 * its text. The `cause` chain is walked for the same reason `isConnectionLevelFailure` walks it:
 * drivers wrap.
 */
export const isUniqueViolation = (
  error: unknown,
  indexName?: string
): boolean => {
  let current: unknown = error
  for (let depth = 0; depth < 5; depth += 1) {
    if (typeof current !== "object" || current === null) return false
    const { code, constraint, message, detail, cause } =
      current as ViolationShape
    if (typeof code === "string" && code === UNIQUE_VIOLATION_CODE) {
      if (indexName === undefined) return true
      if (typeof constraint === "string" && constraint === indexName)
        return true
      const text = `${typeof message === "string" ? message : ""} ${
        typeof detail === "string" ? detail : ""
      }`
      if (text.includes(indexName)) return true
    }
    current = cause
  }
  return false
}
