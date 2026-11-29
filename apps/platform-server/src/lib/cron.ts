/**
 * Minimal 5-field cron (minute hour day-of-month month day-of-week), UTC. Supports a star, a star
 * with a step, a number, a range, a range with a step, and comma lists. Enough for the job
 * dispatcher (PLATFORM-ADMIN-SPEC 7.1); no names, no L or W. When day-of-month and day-of-week are
 * both set, both must match (stricter than Vixie cron, simpler for admins to reason about).
 */

export interface CronFields {
  minute: ReadonlySet<number>
  hour: ReadonlySet<number>
  dom: ReadonlySet<number>
  month: ReadonlySet<number>
  dow: ReadonlySet<number>
}

const RANGES = [
  [0, 59],
  [0, 23],
  [1, 31],
  [1, 12],
  [0, 6],
] as const

function parseField(
  src: string,
  [lo, hi]: readonly [number, number]
): Set<number> | null {
  const out = new Set<number>()
  for (const part of src.split(",")) {
    const m = /^(\*|\d+(?:-\d+)?)(?:\/(\d+))?$/.exec(part)
    if (!m) return null
    const step = m[2] ? Number(m[2]) : 1
    if (step < 1) return null
    let a: number
    let b: number
    if (m[1] === "*") {
      a = lo
      b = hi
    } else if (m[1]!.includes("-")) {
      const [x, y] = m[1]!.split("-").map(Number)
      a = x!
      b = y!
    } else {
      a = Number(m[1])
      b = m[2] ? hi : a
    }
    if (a < lo || b > hi || a > b) return null
    for (let v = a; v <= b; v += step) out.add(v)
  }
  return out.size ? out : null
}

export function parseCron(expr: string): CronFields | null {
  const parts = expr.trim().split(/\s+/)
  if (parts.length !== 5) return null
  const sets = parts.map((p, i) => parseField(p, RANGES[i]!))
  if (sets.some((s) => !s)) return null
  const [minute, hour, dom, month, dow] = sets as Set<number>[]
  return { minute: minute!, hour: hour!, dom: dom!, month: month!, dow: dow! }
}

const matches = (f: CronFields, d: Date) =>
  f.minute.has(d.getUTCMinutes()) &&
  f.hour.has(d.getUTCHours()) &&
  f.dom.has(d.getUTCDate()) &&
  f.month.has(d.getUTCMonth() + 1) &&
  f.dow.has(d.getUTCDay())

/** First matching minute strictly after `after`, or null if none within about 5 years. */
export function nextCronRun(expr: string, after: Date): Date | null {
  const f = parseCron(expr)
  if (!f) return null
  const d = new Date(after.getTime())
  d.setUTCSeconds(0, 0)
  d.setUTCMinutes(d.getUTCMinutes() + 1)
  const limit = after.getTime() + 5 * 366 * 86_400_000
  while (d.getTime() < limit) {
    if (!f.month.has(d.getUTCMonth() + 1)) {
      d.setUTCMonth(d.getUTCMonth() + 1, 1)
      d.setUTCHours(0, 0, 0, 0)
      continue
    }
    if (!f.dom.has(d.getUTCDate()) || !f.dow.has(d.getUTCDay())) {
      d.setUTCDate(d.getUTCDate() + 1)
      d.setUTCHours(0, 0, 0, 0)
      continue
    }
    if (!f.hour.has(d.getUTCHours())) {
      d.setUTCHours(d.getUTCHours() + 1, 0, 0, 0)
      continue
    }
    if (matches(f, d)) return d
    d.setUTCMinutes(d.getUTCMinutes() + 1)
  }
  return null
}

/** Valid expression whose consecutive runs are at least `minMinutes` apart (checked over the next runs). */
export function validateCron(expr: string, minMinutes = 5): boolean {
  if (!parseCron(expr)) return false
  let t = new Date(Date.UTC(2026, 0, 1))
  for (let i = 0; i < 200; i++) {
    const n = nextCronRun(expr, t)
    if (!n) return i > 0
    if (i > 0 && n.getTime() - t.getTime() < minMinutes * 60_000) return false
    t = n
  }
  return true
}
