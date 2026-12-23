/** Convert what a user types ("125.5", "1,200") into integer minor units ("12550"). Pure string math. */
export function toMinorUnits(input: string, digits: number): string | null {
  const cleaned = input.trim().replace(/,/g, "")
  if (!/^\d+(\.\d+)?$/.test(cleaned)) return null
  const [whole = "0", frac = ""] = cleaned.split(".")
  if (frac.length > digits) return null
  return (whole + frac.padEnd(digits, "0")).replace(/^0+(?=\d)/, "")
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

/** Plain non-negative decimal check for quantities and scrap (up to 6 decimals). */
export function isValidQty(input: string): boolean {
  return /^\d{1,12}(\.\d{1,6})?$/.test(input.trim())
}

export function isValidScrap(input: string): boolean {
  if (!/^\d{1,3}(\.\d{1,2})?$/.test(input.trim())) return false
  return Number(input) <= 100
}

/** A base quantity from the API ("12.000000") without the noise: "12", "12.5". */
export function formatQty(qty: string | null): string {
  if (qty === null) return "—"
  const [whole = "0", frac = ""] = qty.split(".")
  const trimmed = frac.replace(/0+$/, "")
  return trimmed ? `${whole}.${trimmed}` : whole
}
