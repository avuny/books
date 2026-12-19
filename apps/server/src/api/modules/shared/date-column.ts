/**
 * Boundary formatting for drizzle `date()` columns (#1351).
 *
 * A `date()` column without `{ mode: "string" }` is typed as `string`
 * in the row type, but the driver hands back a `Date` at runtime, so a
 * mapper that passes the value through serializes a full ISO
 * timestamp ("2026-01-01T00:00:00.000Z") into a DTO field the write
 * contract and `<input type="date">` expect as plain `YYYY-MM-DD`.
 * Every DTO that exposes a date column formats it here — one helper,
 * not a `.toISOString().slice(0, 10)` per mapper. Values already in
 * plain-date form (string-mode columns, seeded rows) pass through
 * unchanged; the date part of a timestamp string is kept as-is.
 */
export function formatDateColumn(value: string | Date): string
export function formatDateColumn(value: string | Date | null): string | null
export function formatDateColumn(
  value: string | Date | null
): string | null {
  if (value === null) return null
  if (value instanceof Date) return value.toISOString().slice(0, 10)
  return value.slice(0, 10)
}
