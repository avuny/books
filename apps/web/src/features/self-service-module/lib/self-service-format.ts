/**
 * Pure formatting helpers for /me. The web never does money or
 * day-count arithmetic with floats: money is an integer minor-unit
 * string, leave balances are integer half-day units.
 */

/** "12500" -> "125.00"; "5" -> "0.05". No float arithmetic anywhere. */
export function formatMinorMoney(minor: string, currency: string): string {
  const negative = minor.startsWith("-")
  const digits = (negative ? minor.slice(1) : minor).replace(/^0+(?=\d)/, "")
  const padded = digits.padStart(3, "0")
  const whole = padded.slice(0, -2)
  const fraction = padded.slice(-2)
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ",")
  return `${negative ? "-" : ""}${grouped}.${fraction} ${currency}`
}

/** Half-day units -> days: 20 -> "10", 5 -> "2.5". */
export function formatDaysHalfUnits(halfUnits: number): string {
  if (halfUnits % 2 === 0) return String(halfUnits / 2)
  return `${Math.floor(halfUnits / 2)}.5`
}

/** "2026-12-07T08:04:00.000Z" -> "08:04" (UTC; the server stores org-tz times, the UI shows the time part only). */
export function formatTimeOfDay(iso: string | null): string {
  if (!iso) return "—"
  return iso.slice(11, 16)
}

/** Worked minutes -> "7h 30m"; null stays an em dash. */
export function formatWorkedMinutes(minutes: number | null): string {
  if (minutes === null) return "—"
  const hours = Math.floor(minutes / 60)
  const rest = minutes % 60
  return `${hours}h ${rest}m`
}

/**
 * ISO timestamp -> a formatted local date ("Dec 6, 2026" /
 * "6 ديسمبر 2026"). The detail view shows this instead of the raw ISO
 * string (#835, defect 1). Arabic uses Latin digits (`ar-u-nu-latn`),
 * the app's number convention (money and ISO dates render in Latin
 * digits in the ar UI too). Null stays an em dash, matching
 * `formatTimeOfDay`.
 */
export function formatLocalDate(iso: string | null, locale: string): string {
  if (!iso) return "—"
  const tag = locale.startsWith("ar") ? "ar-u-nu-latn" : "en"
  // A plain YYYY-MM-DD date column value (#1430) is a calendar date,
  // not an instant: parse it as local midnight so the rendered day
  // never shifts with the viewer's timezone.
  const plain = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso)
  const date = plain
    ? new Date(Number(plain[1]), Number(plain[2]) - 1, Number(plain[3]))
    : new Date(iso)
  return new Intl.DateTimeFormat(tag, { dateStyle: "medium" }).format(date)
}
