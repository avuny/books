import { ParseError } from "./limits.js"

export interface DecodedText {
  encoding: string
  text: string
  /** True when a byte order mark was removed. */
  bom: boolean
}

/** Encodings the wizard offers. Windows-1256 is the common Arabic case. */
export const SUPPORTED_ENCODINGS = [
  "utf-8",
  "utf-16le",
  "utf-16be",
  "windows-1256",
  "windows-1252",
  "iso-8859-6",
] as const

/**
 * BOM first, then strict UTF-8, then the user's fallback (default windows-1252).
 * A NUL byte means a binary file, not text.
 */
export function decodeBytes(
  bytes: Uint8Array,
  forced?: string,
  fallback = "windows-1252"
): DecodedText {
  if (bytes.length === 0) throw new ParseError("EMPTY")
  const head = bytes.subarray(0, 4096)
  const bom =
    bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf
      ? "utf-8"
      : bytes[0] === 0xff && bytes[1] === 0xfe
        ? "utf-16le"
        : bytes[0] === 0xfe && bytes[1] === 0xff
          ? "utf-16be"
          : null
  if (!bom && !(forced && forced.startsWith("utf-16")) && head.includes(0))
    throw new ParseError("BINARY")

  const decode = (enc: string, fatal: boolean) => {
    try {
      return new TextDecoder(enc, { fatal }).decode(bytes)
    } catch (e) {
      if (e instanceof RangeError)
        throw new ParseError("UNSUPPORTED_ENCODING", { encoding: enc })
      throw e
    }
  }
  const strip = (t: string) => (t.charCodeAt(0) === 0xfeff ? t.slice(1) : t)

  if (forced)
    return {
      encoding: forced,
      text: strip(decode(forced, false)),
      bom: bom !== null,
    }
  if (bom) return { encoding: bom, text: strip(decode(bom, false)), bom: true }
  try {
    return { encoding: "utf-8", text: decode("utf-8", true), bom: false }
  } catch (e) {
    if (e instanceof ParseError) throw e
    return { encoding: fallback, text: decode(fallback, false), bom: false }
  }
}

const CANDIDATES = [",", ";", "\t", "|"] as const

/**
 * Picks the delimiter that gives the same column count (above 1) on the most of the first 20 lines.
 * Quotes are respected. Ties go to the earlier candidate; the wizard lets the user override.
 */
export function detectDelimiter(text: string, quote = '"'): string {
  const lines = firstLines(text, 20, quote)
  let best = ","
  let bestScore = -1
  for (const d of CANDIDATES) {
    const counts = lines.map((l) => countFields(l, d, quote))
    const freq = new Map<number, number>()
    for (const c of counts) freq.set(c, (freq.get(c) ?? 0) + 1)
    let mode = 1
    let modeN = 0
    for (const [c, k] of freq)
      if (k > modeN || (k === modeN && c > mode)) ((mode = c), (modeN = k))
    const score = mode > 1 ? modeN * 1000 + mode : 0
    if (score > bestScore) ((best = d), (bestScore = score))
  }
  return best
}

function firstLines(text: string, max: number, quote: string): string[] {
  const out: string[] = []
  let cur = ""
  let inQ = false
  for (let i = 0; i < text.length && out.length < max; i++) {
    const ch = text[i]!
    if (ch === quote) inQ = !inQ
    if (!inQ && (ch === "\n" || ch === "\r")) {
      if (ch === "\r" && text[i + 1] === "\n") i++
      if (cur !== "") out.push(cur)
      cur = ""
    } else cur += ch
  }
  if (cur !== "" && out.length < max) out.push(cur)
  return out
}

function countFields(line: string, d: string, quote: string): number {
  let n = 1
  let inQ = false
  for (const ch of line) {
    if (ch === quote) inQ = !inQ
    else if (ch === d && !inQ) n++
  }
  return n
}

const NUMERIC = /^[+-]?[\d.,\s]+$/
const DATEISH = /^\d{1,4}[-/.]\d{1,2}[-/.]\d{1,4}$/

/** First row is a header unless most of its filled cells look like numbers or dates (import.md section 3). */
export function guessHasHeader(firstRow: string[]): boolean {
  const filled = firstRow.map((c) => c.trim()).filter((c) => c !== "")
  if (filled.length === 0) return false
  const dataLike = filled.filter(
    (c) => NUMERIC.test(c) || DATEISH.test(c)
  ).length
  return dataLike / filled.length <= 0.6
}
