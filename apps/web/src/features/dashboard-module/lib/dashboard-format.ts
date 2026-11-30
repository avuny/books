/** Exact minor-unit formatting. Never coerce money to Number, even above MAX_SAFE_INTEGER. */
export function formatDashboardMoney(
  value: string,
  currency: string,
  language: string
): string {
  if (!/^-?\d+$/.test(value)) throw new Error("Invalid minor-unit amount")
  const amount = BigInt(value)
  const locale = `${language.split("-")[0]}-u-nu-latn`
  const formatter = new Intl.NumberFormat(locale, {
    style: "currency",
    currency,
  })
  const digits = formatter.resolvedOptions().maximumFractionDigits ?? 2
  const scale = 10n ** BigInt(digits)
  const absolute = amount < 0n ? -amount : amount
  const major = absolute / scale
  const fraction = (absolute % scale).toString().padStart(digits, "0")
  const signed = amount < 0n ? -(major || 1n) : major
  return formatter
    .formatToParts(signed)
    .map((part) => {
      if (part.type === "fraction") return fraction
      if (part.type === "integer" && major === 0n) return "0"
      return part.value
    })
    .join("")
}

/** Basis points are integer strings; preserve sign and two decimal places without floating math. */
export function formatDashboardChange(value: string | null): string | null {
  if (value === null) return null
  if (!/^-?\d+$/.test(value)) throw new Error("Invalid basis points")
  const bp = BigInt(value)
  const abs = bp < 0n ? -bp : bp
  return `${bp < 0n ? "-" : bp > 0n ? "+" : ""}${abs / 100n}.${(abs % 100n).toString().padStart(2, "0")}%`
}
