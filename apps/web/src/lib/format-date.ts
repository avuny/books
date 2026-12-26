/**
 * The one date-only formatter for the web app (#1256, #1262).
 *
 * Document dates are date-only fields the API serialises either as
 * `YYYY-MM-DD` or as an ISO instant at UTC midnight
 * (`2026-12-09T00:00:00.000Z`). Printed raw they never follow the
 * interface language; parsed as a local instant they can land on the
 * previous day west of UTC. Read the date part and render it in UTC in
 * the caller's locale — pass `i18n.language`, never omit it, or the
 * runtime default (usually en-US) wins over the interface language.
 */
export function formatDateOnly(
  value: string | null | undefined,
  locale?: string
): string {
  if (!value) return "\u2014"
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

/**
 * `confirmedAt` and the like are true instants rather than date-only fields, so
 * they render in the reader's own time zone - but still in the interface
 * language (#1262): `toLocaleString()` with no locale printed them in the
 * runtime default while the interface was Arabic.
 */
export function formatDateTime(
  value: string | null | undefined,
  locale?: string
): string {
  if (!value) return "\u2014"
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
