import type { TFunction } from "i18next"

/** Status badge text for an assembly order (SPEC section 7). */
export function statusLabel(
  t: TFunction<"assembly-order">,
  status: string
): string {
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
export function formatMinor(
  minor: string | null,
  currency: string,
  locale?: string
): string {
  if (minor === null) return "—"
  const digits = (() => {
    try {
      return (
        new Intl.NumberFormat("en", {
          style: "currency",
          currency,
        }).resolvedOptions().maximumFractionDigits ?? 2
      )
    } catch {
      return 2
    }
  })()
  const negative = minor.startsWith("-")
  const raw = negative ? minor.slice(1) : minor
  const padded = raw.padStart(digits + 1, "0")
  const major =
    digits > 0 ? `${padded.slice(0, -digits)}.${padded.slice(-digits)}` : padded
  try {
    return new Intl.NumberFormat(locale, {
      style: "currency",
      currency,
    }).format(Number(`${negative ? "-" : ""}${major}`))
  } catch {
    return `${negative ? "-" : ""}${major} ${currency}`
  }
}

/**
 * The cost of one base unit of output. The API sends minor units with 6 decimals of a minor unit,
 * so "265.000000" is 265 minor units (2.65 in a 2-decimal currency), not 265 currency units.
 * The sub-minor part is rounded to the currency's smallest unit for display.
 */
export function formatCostPerUnit(
  value: string | null,
  currency: string,
  locale?: string
): string {
  if (value === null) return "—"
  const negative = value.startsWith("-")
  const [whole = "0", frac = ""] = (negative ? value.slice(1) : value).split(
    "."
  )
  if (!/^\d+$/.test(whole)) return "—"
  const roundUp = Number(frac.slice(0, 1) || "0") >= 5
  const minor = (BigInt(whole) + (roundUp ? 1n : 0n)).toString()
  return formatMinor(`${negative ? "-" : ""}${minor}`, currency, locale)
}
