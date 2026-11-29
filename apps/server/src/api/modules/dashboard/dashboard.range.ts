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
