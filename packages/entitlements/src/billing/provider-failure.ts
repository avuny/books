/**
 * A gateway's failure text is third-party input: it arrives in a webhook body nobody here wrote, so
 * it is bounded, flattened and scanned for credentials before it is stored or shown. What we keep is
 * meant to answer "why did this fail" for a human, so anything that looks like a key is not part of
 * the answer.
 */

/** Longest failure reason we keep, in characters. The DTO caps at the same number. */
export const MAX_FAILURE_REASON_LENGTH = 300

const REDACTED = "[redacted]"

/**
 * Credential shapes worth removing from free text: provider key prefixes, bearer tokens, `key=value`
 * assignments, and long opaque tokens (keys, signatures, ids) that carry mixed case and digits.
 */
const SECRET_TEXT_PATTERNS: RegExp[] = [
  /\b(?:sk|pk|rk)_(?:live|test)_[A-Za-z0-9]{8,}/g,
  /\bwhsec_[A-Za-z0-9]{8,}/g,
  /\bBearer\s+[A-Za-z0-9._~+/=-]{8,}/gi,
  /\b(?:api[_-]?key|access[_-]?token|token|secret|password|signature|hmac)\b\s*[:=]\s*\S+/gi,
  /\b[0-9a-f]{32,}\b/g,
  /\b(?=[A-Za-z0-9_-]{32,}\b)(?=[A-Za-z0-9_-]*[A-Z])(?=[A-Za-z0-9_-]*[a-z])(?=[A-Za-z0-9_-]*[0-9])[A-Za-z0-9_-]+\b/g,
]

/** Collapse control characters and runs of whitespace into single spaces. */
const flatten = (s: string) =>
  s
    .replace(/[\u0000-\u001f\u007f]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()

/** Redact anything in free text that looks like a credential. */
export const redactSecretsInText = (s: string): string =>
  SECRET_TEXT_PATTERNS.reduce((acc, re) => acc.replace(re, REDACTED), s)

/** Cut a display string to a bound, marking the cut so a reader knows it continues. */
export const truncateText = (
  s: string,
  max: number = MAX_FAILURE_REASON_LENGTH
): string => (s.length <= max ? s : `${s.slice(0, max - 1)}…`)

export type SanitizedFailureReason = {
  /** What to store, or null when the gateway gave nothing usable. */
  reason: string | null
  /** True when the gateway's text was longer than the bound and was cut. */
  truncated: boolean
}

/**
 * Bound, flatten and redact a provider's failure text. Accepts anything, because the webhook body is
 * not ours: a non-string, an empty string and a string of control characters all mean "no reason".
 */
export function sanitizeFailureReason(raw: unknown): SanitizedFailureReason {
  if (typeof raw !== "string") return { reason: null, truncated: false }
  const clean = redactSecretsInText(flatten(raw))
  if (!clean) return { reason: null, truncated: false }
  return {
    reason: truncateText(clean),
    truncated: clean.length > MAX_FAILURE_REASON_LENGTH,
  }
}
