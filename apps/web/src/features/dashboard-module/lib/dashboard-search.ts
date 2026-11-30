import { DASHBOARD_RANGE_PRESETS } from "@avuny/contracts/dashboard"
import type { DashboardRangePreset } from "@avuny/contracts/dashboard"

/** Presets the header offers. `custom` needs a date picker and comes in a later slice. */
export const HEADER_RANGE_PRESETS = DASHBOARD_RANGE_PRESETS.filter(
  (r): r is Exclude<DashboardRangePreset, "custom"> => r !== "custom"
)

export type DashboardSearch = {
  range: Exclude<DashboardRangePreset, "custom">
  compare: boolean
}

/** URL search to a safe value. Anything unknown falls back to the default, never throws. */
export function parseDashboardSearch(raw: Record<string, unknown>): DashboardSearch {
  const range = HEADER_RANGE_PRESETS.find((r) => r === raw.range) ?? "this_month"
  const compare = raw.compare === false || raw.compare === "false" ? false : true
  return { range, compare }
}
