/**
 * Format a date-only string (`YYYY-MM-DD`, e.g. an expected close date) in
 * the viewer's locale. The value is parsed as UTC midnight so the calendar
 * day never shifts with the viewer timezone. Datetimes (createdAt, wonAt,
 * …) keep the plain `Intl.DateTimeFormat` formatting in their containers.
 */
export function formatDateOnly(iso: string, locale?: string): string {
  try {
    return new Intl.DateTimeFormat(locale, {
      dateStyle: "medium",
      timeZone: "UTC",
    }).format(new Date(iso))
  } catch {
    return iso
  }
}
