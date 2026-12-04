import type { TFunction } from "i18next"

/** Status badge text for an assembly order (SPEC section 7). */
export function statusLabel(t: TFunction<"assembly-order">, status: string): string {
  switch (status) {
    case "DRAFT":
      return t("page.draft")
    case "POSTED":
      return t("page.posted")
    case "REVERSED":
      return t("page.reversed")
    case "CANCELLED":
      return t("page.cancelled")
    default:
      return status
  }
}

/** Money as the user reads it: minor units through the organization currency. */
export function formatMinor(minor: string | null, currency: string, locale?: string): string {
  if (minor === null) return "—"
  const digits = (() => {
    try {
      return new Intl.NumberFormat("en", { style: "currency", currency }).resolvedOptions().maximumFractionDigits ?? 2
    } catch {
      return 2
    }
  })()
  const negative = minor.startsWith("-")
  const raw = negative ? minor.slice(1) : minor
  const padded = raw.padStart(digits + 1, "0")
  const major = digits > 0 ? `${padded.slice(0, -digits)}.${padded.slice(-digits)}` : padded
  try {
    return new Intl.NumberFormat(locale, { style: "currency", currency }).format(
      Number(`${negative ? "-" : ""}${major}`)
    )
  } catch {
    return `${negative ? "-" : ""}${major} ${currency}`
  }
}

/**
 * The cost of one base unit of output. The API sends it as minor units with 6 decimals
 * ("270.000000" = 2.70 in a 2-decimal currency), so it is not a plain minor-unit string.
 */
export function formatCostPerUnit(value: string | null, currency: string, locale?: string): string {
  if (value === null) return "—"
  const amount = Number(value) / 1_000_000
  if (!Number.isFinite(amount)) return "—"
  try {
    return new Intl.NumberFormat(locale, { style: "currency", currency }).format(amount)
  } catch {
    return `${amount.toFixed(2)} ${currency}`
  }
}
