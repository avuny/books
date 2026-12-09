/**
 * The adjustment date is a date-only field that the API serialises as an ISO instant
 * (`2026-12-08T00:00:00.000Z`). Printed raw it reads as an instant where a date belongs, and west
 * of UTC it can even land on the previous day. Read the date part and render it in UTC (#1135).
 */
export function formatDateOnly(
  value: string | null | undefined,
  locale?: string
): string {
  if (!value) return "\u2014"
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value)
  if (!match) return value
  const [, year, month, day] = match as unknown as [string, string, string, string]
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
