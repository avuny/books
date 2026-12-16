/**
 * The journal date is a business date (`2026-12-10`), never an instant. Read the date part
 * and render it in UTC, so a viewer west of UTC never sees the previous day.
 */
export function formatJournalDate(
  value: string | null | undefined,
  locale?: string
): string {
  if (!value) return "—"
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value)
  if (!match) return value
  const [, year, month, day] = match as unknown as [
    string,
    string,
    string,
    string,
  ]
  const date = new Date(Date.UTC(Number(year), Number(month) - 1, Number(day)))
  try {
    return new Intl.DateTimeFormat(locale, {
      timeZone: "UTC",
      dateStyle: "medium",
    }).format(date)
  } catch {
    return `${year}-${month}-${day}`
  }
}

/** A timestamp (posted/created) in the viewer's locale and zone. */
export function formatJournalTimestamp(
  value: string | null | undefined,
  locale?: string
): string {
  if (!value) return "—"
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value
  try {
    return new Intl.DateTimeFormat(locale, {
      dateStyle: "medium",
      timeStyle: "short",
    }).format(date)
  } catch {
    return value
  }
}
