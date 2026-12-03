import type { CreatePosSale } from "@avuny/contracts"

/**
 * Pure cart maths for the quick sale screen. Money is integer minor units (BigInt here, strings on the wire),
 * quantities are decimals with at most six places, held as scaled integers. The server computes the real figures
 * and the receipt shows those; this only drives the totals on screen.
 */

export type CartLine = {
  /** Stable key for React and for merging the same item and unit. */
  key: string
  itemId: string
  name: string
  unitId: string
  unitLabel: string
  /** Quantity as typed, e.g. "2" or "0.5". */
  qty: string
  /** Unit price in major units as typed, e.g. "12.50". */
  price: string
  /** Fixed discount on the line in major units as typed. */
  discount: string
}

const QTY_SCALE = 6
const QTY_PATTERN = /^\d+(\.\d{1,6})?$/

/** "2.5" -> 2500000n. Null for anything that is not a positive plain decimal. */
export function parseQty(input: string): bigint | null {
  const v = input.trim()
  if (!QTY_PATTERN.test(v)) return null
  const [whole = "0", frac = ""] = v.split(".")
  const scaled = BigInt(whole + frac.padEnd(QTY_SCALE, "0"))
  return scaled > 0n ? scaled : null
}

/** "12.5" with 2 digits -> 1250n. Null when it has more places than the currency or is not a plain amount. */
export function parseMoney(input: string, digits: number): bigint | null {
  const v = input.trim().replace(/,/g, "")
  if (!/^\d+(\.\d+)?$/.test(v)) return null
  const [whole = "0", frac = ""] = v.split(".")
  if (frac.length > digits) return null
  return BigInt(whole + frac.padEnd(digits, "0"))
}

/** quantity x unit price, rounded half up to a whole minor unit. */
export function lineGross(qtyScaled: bigint, unitPriceMinor: bigint): bigint {
  const unit = 10n ** BigInt(QTY_SCALE)
  return (qtyScaled * unitPriceMinor + unit / 2n) / unit
}

export type LineFigures = { gross: bigint; discount: bigint; net: bigint }

/** Figures of one line, or null when the quantity, price or discount is invalid, or the discount exceeds the line. */
export function lineFigures(line: CartLine, digits: number): LineFigures | null {
  const qty = parseQty(line.qty)
  const price = parseMoney(line.price || "0", digits)
  const discount = parseMoney(line.discount || "0", digits)
  if (qty === null || price === null || discount === null) return null
  const gross = lineGross(qty, price)
  if (discount > gross) return null
  return { gross, discount, net: gross - discount }
}

export type CartTotals = { subtotal: bigint; discount: bigint; total: bigint; valid: boolean }

export function cartTotals(lines: readonly CartLine[], digits: number): CartTotals {
  let subtotal = 0n
  let discount = 0n
  let valid = lines.length > 0
  for (const l of lines) {
    const f = lineFigures(l, digits)
    if (!f) {
      valid = false
      continue
    }
    subtotal += f.gross
    discount += f.discount
  }
  return { subtotal, discount, total: subtotal - discount, valid }
}

/** Add an item. The same item in the same unit adds one to the quantity instead of making a second line. */
export function addToCart(lines: readonly CartLine[], incoming: CartLine): CartLine[] {
  const i = lines.findIndex((l) => l.itemId === incoming.itemId && l.unitId === incoming.unitId)
  if (i < 0) return [...lines, incoming]
  return lines.map((l, idx) => {
    if (idx !== i) return l
    const current = parseQty(l.qty)
    if (current === null) return l
    const next = current + 10n ** BigInt(QTY_SCALE)
    const whole = next / 10n ** BigInt(QTY_SCALE)
    const frac = String(next % 10n ** BigInt(QTY_SCALE)).padStart(QTY_SCALE, "0").replace(/0+$/, "")
    return { ...l, qty: frac ? `${whole}.${frac}` : String(whole) }
  })
}

export type BuildInput = {
  lines: readonly CartLine[]
  digits: number
  locationId: string
  customerId: string | null
  method: "CASH" | "CARD"
  idempotencyKey: string
}

/** The request body, or null when any line is invalid or the cart is empty. */
export function buildPosSale(input: BuildInput): CreatePosSale | null {
  if (input.lines.length === 0 || !input.locationId) return null
  const lines: CreatePosSale["lines"] = []
  for (const l of input.lines) {
    const f = lineFigures(l, input.digits)
    const qty = parseQty(l.qty)
    const price = parseMoney(l.price || "0", input.digits)
    const discount = parseMoney(l.discount || "0", input.digits)
    if (!f || qty === null || price === null || discount === null) return null
    lines.push({
      itemId: l.itemId,
      quantity: l.qty.trim(),
      unitId: l.unitId,
      locationId: input.locationId,
      unitPrice: price.toString(),
      discountAmount: discount.toString(),
      taxRateBps: 0,
    })
  }
  return {
    idempotencyKey: input.idempotencyKey,
    customerId: input.customerId || null,
    lines,
    paymentMethod: input.method,
    paymentAccountId: null,
  }
}

/** Minor units to the display text of the currency ("12550" -> "125.50"). */
export function formatMinor(minor: bigint | string, digits: number, locale?: string): string {
  const v = typeof minor === "bigint" ? minor : BigInt(minor)
  const negative = v < 0n
  const abs = negative ? -v : v
  const padded = abs.toString().padStart(digits + 1, "0")
  const whole = BigInt(padded.slice(0, padded.length - digits))
  const frac = digits > 0 ? padded.slice(padded.length - digits) : ""
  const wholeText = new Intl.NumberFormat(locale).format(whole)
  const decimal = digits > 0 ? (locale?.startsWith("ar") ? "٫" : ".") : ""
  return `${negative ? "-" : ""}${wholeText}${decimal}${frac}`
}
