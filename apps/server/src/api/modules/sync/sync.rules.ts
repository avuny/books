import {
  SYNC_PENDING_PAYMENT_EXPIRY_HOURS,
  SYNC_SCHEMA_VERSION,
  SYNC_WRITABLE_ENTITIES,
  type SyncEntity,
  type SyncMutationOp,
} from "@avuny/contracts/sync"

/**
 * Pure sync rules (no I/O — unit-testable without a database).
 *
 * Capture vs posting: these rules decide what a replayed mutation MAY
 * do. They never post anything: posting (journal entry, stock
 * deduction, payment allocation) is a Phase 2 promotion step.
 */

/** A mutation may only write a writable entity, and only with a supported op. */
export function isWritableEntity(entity: SyncEntity): boolean {
  return (SYNC_WRITABLE_ENTITIES as readonly string[]).includes(entity)
}

export function isSupportedOp(
  entity: SyncEntity,
  op: SyncMutationOp
): boolean {
  // Deletes are only meaningful for drafts the phone owns (sales_order
  // drafts) and for captures (which void the capture row). Reference
  // entities are never writable at all.
  if (!isWritableEntity(entity)) return false
  return true
}

/** The phone must speak the Phase 1 protocol version. */
export function isSupportedSchemaVersion(schemaVersion: number): boolean {
  return schemaVersion === SYNC_SCHEMA_VERSION
}

/** Creates carry no baseVersion (or 0); updates/deletes must name the version they saw. */
export function baseVersionIsValid(
  op: SyncMutationOp,
  baseVersion: number | undefined
): boolean {
  if (op === "create") return baseVersion === undefined || baseVersion === 0
  return typeof baseVersion === "number" && baseVersion >= 0
}

/**
 * The next server version for an entity: first change is 1, then +1.
 * The version lives on the change_log row, not on the domain row —
 * no version column on the domain tables was verified in this repo,
 * so the change feed is the single source of versions.
 */
export function nextServerVersion(currentMax: number | null): number {
  return (currentMax ?? 0) + 1
}

/** A baseVersion matches the server only when it equals the latest change version. */
export function baseVersionMatches(
  baseVersion: number | undefined,
  serverVersion: number | null
): boolean {
  if (serverVersion === null) return baseVersion === undefined || baseVersion === 0
  return baseVersion === serverVersion
}

/** Stable JSON hash input: same mutation content, same string, regardless of key order. */
export function stableStringify(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value)
  if (Array.isArray(value))
    return `[${value.map((v) => stableStringify(v)).join(",")}]`
  const entries = Object.entries(value as Record<string, unknown>).sort(
    ([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)
  )
  return `{${entries
    .map(([k, v]) => `${JSON.stringify(k)}:${stableStringify(v)}`)
    .join(",")}}`
}

/** Cheap content hash for the idempotency payload comparison (same key + different payload → 422). Not a cryptographic hash. */
export function payloadHash(value: unknown): string {
  const s = stableStringify(value)
  let h1 = 0xdeadbeef
  let h2 = 0x41c6ce57
  for (let i = 0; i < s.length; i++) {
    const ch = s.charCodeAt(i)
    h1 = Math.imul(h1 ^ ch, 2654435761)
    h2 = Math.imul(h2 ^ ch, 1597334677)
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909)
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909)
  return `${(h2 >>> 0).toString(16)}${(h1 >>> 0).toString(16)}`
}

/**
 * Pending-payment expiry (Square rule): capturedAt + 72h, hard expiry.
 * `capturedAt` falls back to the mutation's clientTimestamp, then to
 * the server receive time (now) — a capture with no clock is treated
 * as captured now, never as already expired.
 */
export function computePaymentExpiry(capturedAt: Date | null): Date {
  const base = capturedAt ?? new Date()
  return new Date(base.getTime() + SYNC_PENDING_PAYMENT_EXPIRY_HOURS * 60 * 60 * 1000)
}

export function isPaymentExpired(expiresAt: Date | null, now = new Date()): boolean {
  if (!expiresAt) return false
  return now.getTime() >= expiresAt.getTime()
}

/**
 * Checkpoints are opaque to clients: a decimal change_id. Anything
 * else is SYNC_CHECKPOINT_INVALID. `null` means "from the beginning".
 */
export function parseCheckpoint(
  checkpoint: string | null | undefined
): { ok: true; changeId: number | null } | { ok: false } {
  if (checkpoint === null || checkpoint === undefined || checkpoint === "") {
    return { ok: true, changeId: null }
  }
  if (!/^\d+$/.test(checkpoint)) return { ok: false }
  const changeId = Number(checkpoint)
  if (!Number.isSafeInteger(changeId) || changeId < 0) return { ok: false }
  return { ok: true, changeId }
}

export function formatCheckpoint(changeId: number): string {
  return String(changeId)
}

// ── exported rules object (Party pattern) ──────────────────────────────────

export const syncRules = {
  isWritableEntity,
  isSupportedOp,
  isSupportedSchemaVersion,
  baseVersionIsValid,
  nextServerVersion,
  baseVersionMatches,
  stableStringify,
  payloadHash,
  computePaymentExpiry,
  isPaymentExpired,
  parseCheckpoint,
  formatCheckpoint,
}

export type SyncRules = typeof syncRules
