import { createHash } from "node:crypto"

/** Same columns in any order and any letter case give the same fingerprint. */
export function headerFingerprint(headers: readonly string[]): string {
  const norm = headers.map((h) => h.trim().toLowerCase()).filter((h) => h !== "")
  norm.sort()
  return createHash("sha256").update(norm.join("\u0001")).digest("hex").slice(0, 32)
}
