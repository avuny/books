import { IMPORT_JOB_STATUSES } from "@avuny/contracts"

/** The import history filters as they live in the URL. An absent key means "no filter". */
export interface HistorySearch {
  entity?: string
  status?: string
  from?: string
  to?: string
  page?: number
}

const DAY = /^\d{4}-\d{2}-\d{2}$/

const isRealDay = (v: string) => {
  if (!DAY.test(v)) return false
  const d = new Date(`${v}T00:00:00Z`)
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v
}

/**
 * Reads the raw URL search into a clean filter set. Anything unknown, malformed or out of range is
 * dropped rather than thrown, so a hand-edited or stale link opens the unfiltered list.
 */
export function parseHistorySearch(
  raw: Record<string, unknown>
): HistorySearch {
  const out: HistorySearch = {}
  if (typeof raw.entity === "string" && raw.entity !== "")
    out.entity = raw.entity
  if (
    typeof raw.status === "string" &&
    (IMPORT_JOB_STATUSES as readonly string[]).includes(raw.status)
  ) {
    out.status = raw.status
  }
  if (typeof raw.from === "string" && isRealDay(raw.from)) out.from = raw.from
  if (typeof raw.to === "string" && isRealDay(raw.to)) out.to = raw.to
  if (out.from && out.to && out.from > out.to) delete out.to
  const page =
    typeof raw.page === "number"
      ? raw.page
      : typeof raw.page === "string"
        ? Number(raw.page)
        : NaN
  if (Number.isInteger(page) && page > 1) out.page = page
  return out
}

/** Applies a change and resets to page 1, the way every filter change should. Empty values clear the key. */
export function withFilter(
  current: HistorySearch,
  key: "entity" | "status" | "from" | "to",
  value: string
): HistorySearch {
  const { page: _page, ...rest } = current
  const next: HistorySearch = { ...rest }
  if (value === "") delete next[key]
  else next[key] = value
  return next
}

export const withPage = (
  current: HistorySearch,
  page: number
): HistorySearch => {
  const { page: _page, ...rest } = current
  return page > 1 ? { ...rest, page } : rest
}

export const hasFilters = (s: HistorySearch) =>
  Boolean(s.entity || s.status || s.from || s.to)

export const clearFilters = (): HistorySearch => ({})
