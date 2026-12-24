/**
 * Money is integer minor-unit strings ("12500" = 125.00 in the org
 * currency). Formatting is display only; never parse these into floats
 * for arithmetic. Conversion between what a user types ("125.5") and
 * minor units is pure string math, so no float rounding.
 *
 * Copied from the sales-order module's `format-money.ts` /
 * `money-input.ts` (the repo precedent for minor-unit display); each
 * module owns its copy, like leave owns `leave-days.ts`.
 */

/** Display a minor-unit amount ("12500", "USD") as "125.00 USD". */
export function formatMinorAmount(
  minor: string,
  currency: string,
  locale?: string
): string {
  const digits = currencyDigits(currency)
  const negative = minor.startsWith("-")
  const raw = negative ? minor.slice(1) : minor
  const padded = raw.padStart(digits + 1, "0")
  const whole = padded.slice(0, padded.length - digits)
  const frac = digits > 0 ? padded.slice(padded.length - digits) : ""
  const wholeFmt = new Intl.NumberFormat(locale).format(BigInt(whole))
  const sep = digits > 0 ? "." : ""
  return `${negative ? "-" : ""}${wholeFmt}${sep}${frac} ${currency}`
}

/**
 * Convert what a user types ("125.5", "1,200") into integer minor units
 * as a string ("12550"). Pure string math, so no float rounding. Returns
 * null for anything that is not a plain non-negative decimal within
 * `digits` places.
 */
export function toMinorUnits(input: string, digits: number): string | null {
  const cleaned = input.trim().replace(/,/g, "")
  if (!/^\d+(\.\d+)?$/.test(cleaned)) return null
  const [whole = "0", frac = ""] = cleaned.split(".")
  if (frac.length > digits) return null
  const minor = (whole + frac.padEnd(digits, "0")).replace(/^0+(?=\d)/, "")
  return minor
}

/** Decimal places of a currency, from Intl (2 when unknown). */
export function currencyDigits(currency: string): number {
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
}

/** Integer minor units ("12550") back to the decimal a user edits ("125.50"). */
export function fromMinorUnits(minor: string, digits: number): string {
  if (digits <= 0) return minor
  const padded = minor.padStart(digits + 1, "0")
  return `${padded.slice(0, -digits)}.${padded.slice(-digits)}`
}

/** Sum minor-unit strings exactly (BigInt; never Number). */
export function sumMinorUnits(amounts: readonly string[]): string {
  return amounts.reduce((acc, amount) => acc + BigInt(amount), 0n).toString()
}
