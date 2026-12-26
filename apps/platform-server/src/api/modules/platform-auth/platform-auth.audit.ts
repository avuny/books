import { SECRET_REF_PATTERN } from "@avuny/contracts/platform-admin"
import { platformAuditEvents, type Database } from "@avuny/db"

export interface PlatformAuditEntry {
  /** NULL for anonymous events (a failed login for an unknown email). */
  adminId: string | null
  /** From PLATFORM_AUDIT_ACTIONS; column format is enforced by a DB check. */
  action: string
  /** Kebab-case resource, e.g. "platform-admin", "platform-admin-session". */
  resource: string
  resourceId?: string | null
  before?: Record<string, unknown>
  after?: Record<string, unknown>
  ipAddress?: string | null
}

const MASK = "***"

/**
 * Keys that name a credential. Deliberately narrower than the read path's
 * `isCredentialLikeKey`: that rule also masks any key containing "key", which is
 * right for a gateway config shown on screen and wrong here, because audit rows
 * carry permission keys (`key: "limit.users"`) and cache keys that are the record
 * of what changed.
 */
const SECRET_KEY = /(secret|token|passw|credential|private|apikey|api_key|hmac|bearer|authorization|cookie)/i

/**
 * Values in a shape only a credential takes: provider keys, AWS key ids, JWTs,
 * PEM private keys, GitHub tokens, bearer tokens. Deliberately narrower than
 * `isCredentialLikeValue`, which also masks any string of 32+ base64-ish
 * characters. UUIDs and SHA-256 hashes match that rule, and an audit row that
 * cannot say which organization or which content hash it touched is not an audit
 * row. Unstructured high-entropy secrets under an innocuous key are therefore
 * caught by the key rule or not at all; the trade is deliberate.
 */
const SECRET_VALUE =
  /^(?:[sprk]k_(?:live|test)_|AKIA[0-9A-Z]{16}$|gh[pousr]_[A-Za-z0-9]{20,}$|eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.|Bearer\s+\S+$|-----BEGIN [A-Z ]*PRIVATE KEY-----)/

/**
 * Keys whose value is a *reference* to a secret rather than a secret (#2226).
 * `secretRef` names an environment variable; the contract validates it against
 * `SECRET_REF_PATTERN` and rejects reserved names, so its value cannot be the
 * credential itself. Masking it left the row saying a secret reference changed
 * but not which one, which is the one question the row exists to answer.
 */
const SECRET_REF_KEY = /^secret_?ref$/i

/**
 * True only for a value that is provably an environment-variable name: it matches
 * the pattern the contract enforces and is not credential-shaped itself. An AWS
 * key id pasted into the field also satisfies that pattern, so the second test
 * keeps it masked rather than letting this rule become a hole in the first.
 */
const isSecretReference = (key: string, value: unknown): boolean =>
  SECRET_REF_KEY.test(key) &&
  typeof value === "string" &&
  SECRET_REF_PATTERN.test(value) &&
  !SECRET_VALUE.test(value)

const maskValue = (value: unknown, depth = 0): unknown => {
  if (depth > 8) return MASK
  if (Array.isArray(value)) return value.map((item) => maskValue(item, depth + 1))
  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value as Record<string, unknown>).map(([key, item]) => [
        key,
        isSecretReference(key, item)
          ? item
          : SECRET_KEY.test(key)
            ? MASK
            : maskValue(item, depth + 1),
      ])
    )
  }
  if (typeof value === "string") return SECRET_VALUE.test(value) ? MASK : value
  return value
}

/**
 * The snapshot as it goes into the row (#2142, BKS-04). The rule used to be a
 * comment asking callers to remember (PA-R11), and a caller that forgot wrote the
 * secret into an append-only table that cannot be edited afterwards. Masking on
 * write is lossy on purpose and idempotent (`***` masks to `***`), so a call site
 * that masks its own snapshot keeps working.
 */
const maskSnapshot = (
  value: Record<string, unknown> | undefined
): Record<string, unknown> | null =>
  value ? (maskValue(value) as Record<string, unknown>) : null

/**
 * Append-only audit write (PA-R6). The table rejects UPDATE, DELETE and TRUNCATE
 * at the database level. Credential-shaped values are masked here rather than
 * trusted to each caller (PA-R11); `dbOrTx` accepts a transaction handle so the
 * audit row commits with the action.
 */
export async function writePlatformAudit(
  dbOrTx: Database,
  entry: PlatformAuditEntry
): Promise<void> {
  await dbOrTx.insert(platformAuditEvents).values({
    adminId: entry.adminId,
    action: entry.action,
    resource: entry.resource,
    resourceId: entry.resourceId ?? null,
    before: maskSnapshot(entry.before),
    after: maskSnapshot(entry.after),
    ipAddress: entry.ipAddress ?? null,
  })
}
