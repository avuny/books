import { DOCUMENT_QUOTA_TYPES } from "./document-quotas.js"

/**
 * Limits that can never be unlimited (owner direction, 2026-12-02): storage, the per-file size and
 * every document quota, enforced or reserved. A stored `-1` or a missing value never means "no
 * cap" for these keys. The engine treats both as 0 (nothing allowed) and the admin app refuses to
 * save `-1`, a negative number or an empty value.
 */
export const FINITE_ONLY_LIMIT_KEYS: ReadonlySet<string> = new Set([
  "limit.storage_bytes",
  "limit.attachment_max_bytes",
  ...DOCUMENT_QUOTA_TYPES.map((t) => t.key),
])

export function isFiniteOnlyLimit(key: string): boolean {
  return FINITE_ONLY_LIMIT_KEYS.has(key)
}
