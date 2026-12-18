/**
 * Journal amounts travel as integer minor-unit strings ("42000"). Render them as currency
 * without ever parsing them into a float first: the decimal string is built by string math,
 * then Intl formats it. Amounts are bounded by the contracts' safe-integer cap, so the
 * Number conversion at format time is exact at currency precision.
 */

/**
 * Intl disambiguates some symbols in Arabic (`US$`, `UK£`) where English
 * renders the bare symbol (`$`, `£`), and the Latin prefix reads reversed
 * in an RTL paragraph (#1521). `currencyDisplay: "narrowSymbol"` does not
 * change that output and would regress Arabic EGP (`ج.م.` -> `E£`), so:
 * when the English symbol is a single bare symbol, use it in every locale;
 * otherwise keep Intl's locale symbol (Arabic-script symbols included).
 */
function currencySymbol(currency: string, localeSymbol: string): string {
  try {
    const english = new Intl.NumberFormat("en", {
      style: "currency",
      currency,
    })
      .formatToParts(0)
      .find((part) => part.type === "currency")?.value
    return english && /^[^A-Za-z0-9\s]$/.test(english)
      ? english
      : localeSymbol
  } catch {
    return localeSymbol
  }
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

/** Integer minor units ("42000") to the decimal string ("420.00"), by string math. */
export function minorToDecimal(minor: string, digits: number): string {
  const negative = minor.startsWith("-")
  const absolute = negative ? minor.slice(1) : minor
  if (digits <= 0) return negative ? `-${absolute}` : absolute
  const padded = absolute.padStart(digits + 1, "0")
  const decimal = `${padded.slice(0, -digits)}.${padded.slice(-digits)}`
  return negative ? `-${decimal}` : decimal
}

/** Minor units as a localized currency amount ("$420.00", "٤٢٠٫٠٠ $"). */
export function formatMinorAmount(
  minor: string,
  currency: string,
  locale?: string
): string {
  const decimal = minorToDecimal(minor, currencyDigits(currency))
  try {
    return new Intl.NumberFormat(locale, {
      style: "currency",
      currency,
    })
      .formatToParts(Number(decimal))
      .map((part) =>
        part.type === "currency"
          ? currencySymbol(currency, part.value)
          : part.value
      )
      .join("")
  } catch {
    return `${decimal} ${currency}`
  }
}
