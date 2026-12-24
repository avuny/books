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

/**
 * Convert a unit cost the user sees in MAJOR units ("12.50") to the MINOR-unit
 * decimal string the item opening-stock API expects ("1250" at exponent 2).
 *
 * Unlike toMinorUnits in the sales/purchase modules, this is an EXACT decimal
 * shift: a cost with up to 6 decimals stays exact ("0.123456" at exponent 2 ->
 * "12.3456" minor), because opening-stock costs are allowed decimal minor units
 * (the server computes line values with 6-decimal precision). Pure string math,
 * so no float rounding. Returns null for anything that is not a plain
 * non-negative decimal.
 */
export function majorToMinorCost(input: string, digits: number): string | null {
  const cleaned = input.trim().replace(/,/g, "")
  if (!/^\d+(\.\d+)?$/.test(cleaned)) return null
  const [whole = "0", frac = ""] = cleaned.split(".")
  const paddedFrac = frac.padEnd(digits, "0")
  const wholeMinor = (whole + paddedFrac.slice(0, digits)).replace(
    /^0+(?=\d)/,
    ""
  )
  const fracMinor = paddedFrac.slice(digits)
  return fracMinor ? `${wholeMinor}.${fracMinor}` : wholeMinor
}
