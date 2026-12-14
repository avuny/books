import { foldLatin, normalizeHeader } from "./fingerprint.js"
import type { MappingRule, TargetField } from "./schema.js"

export const SUGGEST_FUZZY_THRESHOLD = 0.75
/** Matches at or above this are applied without a click. */
export const AUTO_CONFIRM_CONFIDENCE = 90

export interface SuggestOptions {
  /** Verified header names per target for a source profile (layout 1, layout 2, layout 3): confidence 95. */
  profileNames?: Record<string, string[]>
}

export interface Suggestion {
  rule: MappingRule
  header: string
  /** More than one destination scored the same for this column. */
  tied: boolean
}

function levenshtein(a: string, b: string): number {
  const m = a.length
  const n = b.length
  if (m === 0) return n
  if (n === 0) return m
  let prev = Array.from({ length: n + 1 }, (_, j) => j)
  for (let i = 1; i <= m; i++) {
    const cur = [i]
    for (let j = 1; j <= n; j++) {
      cur[j] = Math.min(prev[j]! + 1, cur[j - 1]! + 1, prev[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1))
    }
    prev = cur
  }
  return prev[n]!
}

function similarity(a: string, b: string): number {
  if (a === "" || b === "") return 0
  const edit = 1 - levenshtein(a, b) / Math.max(a.length, b.length)
  const ta = new Set(a.split(" "))
  const tb = new Set(b.split(" "))
  let inter = 0
  for (const t of ta) if (tb.has(t)) inter++
  const jac = inter / (ta.size + tb.size - inter)
  return Math.max(edit, jac)
}

const key = (s: string) => foldLatin(normalizeHeader(s))

/** Confidence of one header against one destination. 0 when it does not match. */
export function scoreHeader(header: string, target: TargetField, opts: SuggestOptions = {}): number {
  const raw = header.replace(/^\uFEFF/, "").trim()
  const h = key(header)
  if (h === "") return 0
  const names = [target.key, target.label.en, target.label.ar]
  if (names.some((n) => n === raw)) return 100
  if (names.some((n) => key(n) === h)) return 90 // punctuation and case insensitive equality
  if ((opts.profileNames?.[target.key] ?? []).some((n) => key(n) === h)) return 95
  const aliases = [...(target.aliases?.en ?? []), ...(target.aliases?.ar ?? [])]
  if (aliases.some((a) => key(a) === h)) return 90
  let best = 0
  for (const n of [...names, ...aliases]) best = Math.max(best, similarity(h, key(n)))
  if (best < SUGGEST_FUZZY_THRESHOLD) return 0
  return Math.min(80, 60 + Math.round(((best - SUGGEST_FUZZY_THRESHOLD) / (1 - SUGGEST_FUZZY_THRESHOLD)) * 20))
}

/**
 * Deterministic auto mapping: best score first, ties broken by destination order then column order.
 * One column maps to at most one destination and the other way round. Importable targets only.
 * A column that two destinations match equally is capped at 60 and needs the user's click.
 */
export function suggestMapping(headers: readonly string[], targets: readonly TargetField[], opts: SuggestOptions = {}): Suggestion[] {
  type Cand = { ti: number; hi: number; score: number }
  const cands: Cand[] = []
  targets.forEach((t, ti) => {
    if (!t.importable) return
    headers.forEach((h, hi) => {
      const score = scoreHeader(h, t, opts)
      if (score > 0) cands.push({ ti, hi, score })
    })
  })
  cands.sort((a, b) => b.score - a.score || a.ti - b.ti || a.hi - b.hi)
  const usedT = new Set<number>()
  const usedH = new Set<number>()
  const out: Suggestion[] = []
  for (const c of cands) {
    if (usedT.has(c.ti) || usedH.has(c.hi)) continue
    const tied = cands.some((o) => o.hi === c.hi && o.ti !== c.ti && o.score === c.score && !usedT.has(o.ti))
    const confidence = tied ? Math.min(c.score, 60) : c.score
    usedT.add(c.ti)
    usedH.add(c.hi)
    const target = targets[c.ti]!
    out.push({
      header: headers[c.hi]!,
      tied,
      rule: {
        target: target.key,
        from: { column: headers[c.hi]!.trim() },
        steps: [],
        onEmpty: "ignore",
        confidence,
        confirmed: confidence >= AUTO_CONFIRM_CONFIDENCE,
      },
    })
  }
  // Report in destination order so required fields come out where the descriptor put them.
  return out.sort((a, b) => targets.findIndex((t) => t.key === a.rule.target) - targets.findIndex((t) => t.key === b.rule.target))
}
