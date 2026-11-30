import { unzipSync } from "fflate"

/**
 * Reads a migration package ZIP under strict limits (security.md section 3). Sizes come from the
 * central directory and are checked before anything is inflated; the inflated length must then match
 * what the directory declared. Nothing is written to disk and no entry name is ever used as a path.
 */
export const ZIP_LIMITS = {
  /** The uploaded file. */
  compressedBytes: 50 * 1024 * 1024,
  entries: 64,
  /** One entry and the sum of all entries, uncompressed. */
  entryBytes: 50 * 1024 * 1024,
  totalBytes: 100 * 1024 * 1024,
  /** Largest allowed uncompressed/compressed ratio, for entries above 1 MB. */
  ratio: 100,
  nameLength: 120,
} as const

export type ZipCode = "ZIP_TOO_LARGE" | "ZIP_TOO_MANY_ENTRIES" | "ZIP_UNSAFE_PATH" | "ZIP_BOMB" | "ZIP_UNREADABLE" | "ZIP_DUPLICATE_ENTRY"
export type ZipResult = { ok: true; files: Map<string, Buffer> } | { ok: false; code: ZipCode; message: string }

const fail = (code: ZipCode, message: string): ZipResult => ({ ok: false, code, message })

// eslint-disable-next-line no-control-regex
const CONTROL = /[\u0000-\u001F\u007F]/

/** Flat names only: no folders, no absolute paths, no `..`, no backslashes, no control characters. */
export function safeEntryName(name: string): boolean {
  if (name.length === 0 || name.length > ZIP_LIMITS.nameLength) return false
  if (CONTROL.test(name)) return false
  if (name.includes("/") || name.includes("\\") || name.includes(":")) return false
  if (name === "." || name === ".." || name.startsWith(".")) return false
  return true
}

export function readZip(bytes: Uint8Array, limits: typeof ZIP_LIMITS = ZIP_LIMITS): ZipResult {
  if (bytes.length > limits.compressedBytes) return fail("ZIP_TOO_LARGE", "The archive is too large")
  if (bytes.length < 22) return fail("ZIP_UNREADABLE", "This is not a ZIP file")

  // Pass 1: look at the directory only. Returning false skips every entry, so nothing is inflated.
  const seen: { name: string; size: number; packed: number; method: number }[] = []
  try {
    unzipSync(bytes, {
      filter(f) {
        seen.push({ name: f.name, size: f.originalSize, packed: f.size, method: f.compression })
        return false
      },
    })
  } catch {
    return fail("ZIP_UNREADABLE", "This is not a readable ZIP file")
  }
  if (seen.length > limits.entries) return fail("ZIP_TOO_MANY_ENTRIES", `The archive has more than ${limits.entries} entries`)
  const names = new Set<string>()
  let total = 0
  for (const e of seen) {
    if (e.name.endsWith("/") && e.size === 0) return fail("ZIP_UNSAFE_PATH", "Folders are not allowed in a package")
    if (!safeEntryName(e.name)) return fail("ZIP_UNSAFE_PATH", "An entry has an unsafe name")
    const key = e.name.toLowerCase()
    if (names.has(key)) return fail("ZIP_DUPLICATE_ENTRY", "Two entries have the same name")
    names.add(key)
    if (e.method !== 0 && e.method !== 8) return fail("ZIP_UNREADABLE", "An entry uses an unsupported compression")
    if (e.size > limits.entryBytes) return fail("ZIP_BOMB", "An entry is too large when unpacked")
    if (e.size > 1024 * 1024 && e.size > Math.max(e.packed, 1) * limits.ratio) return fail("ZIP_BOMB", "An entry compresses suspiciously well")
    total += e.size
    if (total > limits.totalBytes) return fail("ZIP_BOMB", "The archive is too large when unpacked")
  }

  // Pass 2: inflate, then check that the real size is the declared size.
  const declared = new Map(seen.map((e) => [e.name, e.size]))
  let out: Record<string, Uint8Array>
  try {
    out = unzipSync(bytes)
  } catch {
    return fail("ZIP_UNREADABLE", "This is not a readable ZIP file")
  }
  const files = new Map<string, Buffer>()
  for (const [name, data] of Object.entries(out)) {
    if (data.length !== declared.get(name)) return fail("ZIP_BOMB", "An entry is not the size its header says")
    files.set(name, Buffer.from(data))
  }
  return { ok: true, files }
}
