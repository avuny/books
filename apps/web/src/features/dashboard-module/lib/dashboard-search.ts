import {
  DASHBOARD_CUSTOM_RANGE_MAX_MONTHS,
  DASHBOARD_RANGE_PRESETS,
} from "@avuny/contracts/dashboard"
import type { DashboardRangePreset } from "@avuny/contracts/dashboard"

/** Presets that need no dates. */
export const HEADER_RANGE_PRESETS = DASHBOARD_RANGE_PRESETS.filter(
  (r): r is Exclude<DashboardRangePreset, "custom"> => r !== "custom"
)

export type DashboardSearch = {
  range: DashboardRangePreset
  compare: boolean
  /** Inclusive whole days (YYYY-MM-DD), present only when range is "custom". */
  from?: string
  to?: string
}

const parseDay = (iso: unknown): Date | null => {
  if (typeof iso !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return null
  const d = new Date(`${iso}T00:00:00Z`)
  return Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== iso
    ? null
    : d
}

/** Same rule as the server: both dates real, from <= to, shorter than the max number of months. */
export function isValidCustomRange(from: unknown, to: unknown): boolean {
  const f = parseDay(from)
  const t = parseDay(to)
  if (!f || !t || f > t) return false
  const limit = new Date(f)
  limit.setUTCMonth(limit.getUTCMonth() + DASHBOARD_CUSTOM_RANGE_MAX_MONTHS)
  return t < limit
}

/** URL search to a safe value. Anything unknown or invalid falls back to the default, never throws. */
export function parseDashboardSearch(
  raw: Record<string, unknown>
): DashboardSearch {
  const compare =
    raw.compare === false || raw.compare === "false" ? false : true
  if (raw.range === "custom" && isValidCustomRange(raw.from, raw.to)) {
    return {
      range: "custom",
      compare,
      from: raw.from as string,
      to: raw.to as string,
    }
  }
  const range =
    HEADER_RANGE_PRESETS.find((r) => r === raw.range) ?? "this_month"
  return { range, compare }
}

/** The widget query for a search. Dates are sent only for a custom range, as the server requires. */
export function widgetRangeInput(search: DashboardSearch) {
  return {
    range: search.range,
    compare: search.compare ? ("true" as const) : ("false" as const),
    ...(search.range === "custom" ? { from: search.from, to: search.to } : {}),
  }
}
