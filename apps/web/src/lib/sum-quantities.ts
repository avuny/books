/**
 * Add decimal quantity strings (up to 6 decimals) without float errors.
 * Missing or invalid values count as 0. Returns a plain decimal string, e.g. "12.5".
 */
export function sumQuantities(
  values: Array<string | null | undefined>
): string {
  const SCALE = 6
  let total = 0n
  for (const v of values) {
    if (!v || !/^-?\d+(\.\d+)?$/.test(v)) continue
    const neg = v.startsWith("-")
    const [int, frac = ""] = v.replace("-", "").split(".")
    const scaled = BigInt(int + frac.padEnd(SCALE, "0").slice(0, SCALE))
    total += neg ? -scaled : scaled
  }
  const neg = total < 0n
  const abs = (neg ? -total : total).toString().padStart(SCALE + 1, "0")
  const int = abs.slice(0, -SCALE)
  const frac = abs.slice(-SCALE).replace(/0+$/, "")
  return `${neg ? "-" : ""}${int}${frac ? "." + frac : ""}`
}
