import type { SyncAuditChainEntry, Tx } from "@avuny/db"
import { isUniqueViolation } from "../shared/pg-errors.js"
import type { SyncRepository } from "./sync.types.js"

/**
 * Hash-chained audit log (Phase 3, migration 0068).
 *
 * What this is: a tamper-evidence layer over the sync audit trail,
 * NOT a replacement for it. The activity log / platform_audit_events
 * stay the primary, human-readable audit trail (who did what, with
 * the module's permission and event model). The chain records the
 * same events as hash-linked rows so a later edit, deletion or
 * reordering is detectable: each entry stores
 *   entry_hash = SHA-256(prev_hash || canonical_json(payload))
 * and a per-org `seq` (unique per org, so a gap is detectable).
 *
 * What it is NOT: it does not prove completeness. Appends are
 * best-effort (a chain failure never fails the operation it audits
 * — see the callers), so a missing event is a missing event, not a
 * broken link. `verifyAuditChain` proves that everything recorded
 * is intact and in order; it cannot prove that nothing was left
 * out. Do not present it as a completeness guarantee.
 *
 * Hashing uses Web Crypto (no dependency, runs on Cloudflare
 * Workers as well as Node), the same approach as the SigV4 signer
 * in sync.attachments.ts. Canonical JSON sorts object keys so the
 * same payload always hashes the same way.
 */
export const SYNC_AUDIT_CHAIN_VERIFY_LIMIT = 10_000

export function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value) ?? "null"
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(",")}]`
  const entries = Object.entries(value as Record<string, unknown>)
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([k, v]) => `${JSON.stringify(k)}:${canonicalJson(v)}`)
  return `{${entries.join(",")}}`
}

const sha256Hex = async (data: string): Promise<string> => {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(data)
  )
  return [...new Uint8Array(digest)]
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("")
}

export async function computeChainEntryHash(
  prevHash: string | null,
  payload: Record<string, unknown>
): Promise<string> {
  return sha256Hex(`${prevHash ?? "GENESIS"}:${canonicalJson(payload)}`)
}

/**
 * How many times an append re-reads the chain after losing the seq race. Three appends landing
 * on one org inside one read is already unusual; a budget this small still turns a collision
 * into a lost event only when the contention is pathological.
 */
export const SYNC_AUDIT_CHAIN_APPEND_ATTEMPTS = 4

/**
 * Append one entry, chaining onto the latest entry for the org.
 * Best-effort by callers: wrap in try/catch and never let a chain
 * failure fail the audited operation. When `tx` is supplied the
 * append runs inside it (same transaction as the audited write).
 *
 * The read-then-insert is a race: two appends that read the same
 * latest compute the same `seq`, and `ux_sync_audit_chain_org_seq`
 * lets exactly one land. The loser re-reads and retries, so the
 * second event is recorded rather than dropped from the chain (#2146).
 * Inside a caller's transaction a unique violation has already aborted
 * it, so there is nothing to retry: that error surfaces.
 */
export async function appendChainEntry(
  repo: SyncRepository,
  input: {
    orgId: string
    event: string
    resourceId?: string | null
    payload: Record<string, unknown>
  },
  tx?: Tx
): Promise<SyncAuditChainEntry> {
  const attempts = tx ? 1 : SYNC_AUDIT_CHAIN_APPEND_ATTEMPTS
  for (let attempt = 1; ; attempt++) {
    const latest = await repo.latestAuditChainEntry(input.orgId, tx)
    const prevHash = latest?.entryHash ?? null
    const seq = (latest?.seq ?? 0) + 1
    const payload = {
      event: input.event,
      resourceId: input.resourceId ?? null,
      ...input.payload,
    }
    const entryHash = await computeChainEntryHash(prevHash, payload)
    try {
      return await repo.appendAuditChainEntry(
        {
          orgId: input.orgId,
          seq,
          prevHash,
          entryHash,
          event: input.event,
          resourceId: input.resourceId ?? null,
          payload,
        },
        tx
      )
    } catch (error) {
      // Another append took this seq between the read and the insert. Re-read and chain onto
      // what actually landed; anything else (or a spent budget) is the caller's to handle.
      if (
        attempt >= attempts ||
        !isUniqueViolation(error, "ux_sync_audit_chain_org_seq")
      ) {
        throw error
      }
    }
  }
}

export interface AuditChainVerification {
  ok: boolean
  entries: number
  /** First seq where the chain breaks (null when intact). */
  brokenAtSeq: number | null
  reason: string | null
}

/** Recompute every link in the org's chain (bounded by limit, newest-first storage, seq order). */
export async function verifyAuditChain(
  repo: SyncRepository,
  orgId: string,
  limit: number = SYNC_AUDIT_CHAIN_VERIFY_LIMIT
): Promise<AuditChainVerification> {
  const entries = await repo.listAuditChainEntries(orgId, limit)
  let prevHash: string | null = null
  let expectedSeq: number | null = null
  for (const entry of entries) {
    if (expectedSeq !== null && entry.seq !== expectedSeq) {
      return {
        ok: false,
        entries: entries.length,
        brokenAtSeq: entry.seq,
        reason: `Sequence gap: expected seq ${expectedSeq}, found ${entry.seq}`,
      }
    }
    if (entry.prevHash !== prevHash) {
      return {
        ok: false,
        entries: entries.length,
        brokenAtSeq: entry.seq,
        reason: `Previous-hash link broken at seq ${entry.seq}`,
      }
    }
    const recomputed = await computeChainEntryHash(
      prevHash,
      entry.payload as Record<string, unknown>
    )
    if (recomputed !== entry.entryHash) {
      return {
        ok: false,
        entries: entries.length,
        brokenAtSeq: entry.seq,
        reason: `Entry hash mismatch at seq ${entry.seq} (payload was altered)`,
      }
    }
    prevHash = entry.entryHash
    expectedSeq = entry.seq + 1
  }
  return { ok: true, entries: entries.length, brokenAtSeq: null, reason: null }
}
