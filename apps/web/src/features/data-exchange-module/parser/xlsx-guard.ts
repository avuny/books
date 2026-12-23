import { ParseError } from "./limits.js"

/** security.md section 3: reject past 50 MB uncompressed or a compression ratio above 100. */
export const XLSX_GUARD = {
  uncompressedBytes: 50 * 1024 * 1024,
  ratio: 100,
  entries: 2000,
} as const

const BLOCKED = [
  /^xl\/vbaProject\.bin$/i,
  /^xl\/externalLinks\//i,
  /^xl\/embeddings\//i,
  /^xl\/activeX\//i,
  /\.bin$/i,
]

/**
 * Reads the ZIP central directory only (nothing is inflated) and refuses files that look like
 * zip bombs, macros, external links or embedded objects. Formulas are never evaluated by the reader.
 */
export function inspectXlsxPackage(bytes: Uint8Array): void {
  const unsafe = (reason: string): never => {
    throw new ParseError("UNSAFE_FILE", { reason })
  }
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  let end = -1
  for (
    let i = bytes.length - 22;
    i >= Math.max(0, bytes.length - 22 - 65535);
    i--
  ) {
    if (v.getUint32(i, true) === 0x06054b50) {
      end = i
      break
    }
  }
  if (end < 0) throw new ParseError("UNREADABLE")
  const count = v.getUint16(end + 10, true)
  let p = v.getUint32(end + 16, true)
  if (count === 0xffff || p === 0xffffffff) return unsafe("zip64")
  if (count > XLSX_GUARD.entries) return unsafe("entries")
  let total = 0
  for (let i = 0; i < count; i++) {
    if (p + 46 > bytes.length || v.getUint32(p, true) !== 0x02014b50)
      throw new ParseError("UNREADABLE")
    const compressed = v.getUint32(p + 20, true)
    const size = v.getUint32(p + 24, true)
    const nameLen = v.getUint16(p + 28, true)
    const extraLen = v.getUint16(p + 30, true)
    const commentLen = v.getUint16(p + 32, true)
    const name = new TextDecoder().decode(
      bytes.subarray(p + 46, p + 46 + nameLen)
    )
    if (BLOCKED.some((re) => re.test(name))) return unsafe("blocked-part")
    if (/(^|\/)\.\.(\/|$)|^\//.test(name)) return unsafe("path")
    total += size
    if (total > XLSX_GUARD.uncompressedBytes) return unsafe("uncompressed-size")
    if (size > 1024 * 1024 && size > Math.max(compressed, 1) * XLSX_GUARD.ratio)
      return unsafe("ratio")
    p += 46 + nameLen + extraLen + commentLen
  }
  if (
    total > Math.max(bytes.length, 1024) * XLSX_GUARD.ratio &&
    total > 1024 * 1024
  )
    return unsafe("ratio")
}
