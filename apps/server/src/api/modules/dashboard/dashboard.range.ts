import {
  DASHBOARD_CUSTOM_RANGE_MAX_MONTHS,
  type DashboardWidgetQuery,
} from "@avuny/contracts"

export interface ValidRange {
  preset: DashboardWidgetQuery["range"]
  /** Set only for a custom range; presets are resolved per organization timezone by the widgets. */
  from?: string
  to?: string
}

const parse = (iso: string): Date | null => {
  const d = new Date(`${iso}T00:00:00Z`)
  return Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== iso
    ? null
    : d
}

/**
 * Validates the range query. A preset must not carry dates. A custom range needs both dates,
 * `from <= to` (both inclusive, same rule as the P&L report) and at most 24 months.
 * Returns null when the range is not valid.
 */
export function validateRange(query: DashboardWidgetQuery): ValidRange | null {
  if (query.range !== "custom") {
    return query.from || query.to ? null : { preset: query.range }
  }
  if (!query.from || !query.to) return null
  const from = parse(query.from)
  const to = parse(query.to)
  if (!from || !to || from > to) return null
  const limit = new Date(from)
  limit.setUTCMonth(limit.getUTCMonth() + DASHBOARD_CUSTOM_RANGE_MAX_MONTHS)
  if (to >= limit) return null
  return { preset: "custom", from: query.from, to: query.to }
}

export interface Period {
  from: string
  to: string
}

const iso = (d: Date) => d.toISOString().slice(0, 10)
const day = (s: string) => new Date(`${s}T00:00:00Z`)
const addDays = (s: string, n: number) => {
  const d = day(s)
  d.setUTCDate(d.getUTCDate() + n)
  return iso(d)
}
const monthStart = (y: number, m: number) => iso(new Date(Date.UTC(y, m, 1)))
const monthEnd = (y: number, m: number) => iso(new Date(Date.UTC(y, m + 1, 0)))

/**
 * Turns a validated range into whole inclusive days. `today` is the organization's own date, so
 * a preset never depends on the server clock zone. Calendar year and quarter (SPEC 6.4).
 */
export function resolvePeriod(range: ValidRange, today: string): Period {
  if (range.preset === "custom") return { from: range.from!, to: range.to! }
  const t = day(today)
  const y = t.getUTCFullYear()
  const m = t.getUTCMonth()
  switch (range.preset) {
    case "this_month":
      return { from: monthStart(y, m), to: today }
    case "last_month":
      return { from: monthStart(y, m - 1), to: monthEnd(y, m - 1) }
    case "this_quarter":
      return { from: monthStart(y, m - (m % 3)), to: today }
    case "this_year":
      return { from: monthStart(y, 0), to: today }
    default:
      return { from: monthStart(y, m - 11), to: today }
  }
}

/** The period of equal length that ends the day before `period` starts. */
export function previousPeriod(period: Period): Period {
  const days =
    Math.round((day(period.to).getTime() - day(period.from).getTime()) / 864e5) + 1
  return { from: addDays(period.from, -days), to: addDays(period.from, -1) }
}

/**
 * Change against a previous value in basis points (100 = 1%), as a string, or null when the
 * previous value is 0 (the UI shows "new", never infinity). Integer math, rounds half away from 0.
 */
export function changeBp(current: bigint, previous: bigint): string | null {
  if (previous === 0n) return null
  const abs = previous < 0n ? -previous : previous
  const num = (current - previous) * 10000n
  const q = num / abs
  const r = num % abs
  const rounded = r * 2n >= abs ? q + 1n : r * 2n <= -abs ? q - 1n : q
  return rounded.toString()
}
