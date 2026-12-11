import { divideDecimal } from "../inventory-adjustment/inventory-adjustment.service.js"
/**
 * Server-side price authority for the quick sale (owner decision on #801, 2026-12-07):
 * the cashier never enters, edits or overrides a selling price. The server resolves each
 * line's price from the stored item prices, exactly as the sale screen displays them
 * (apps/web features/pos-sale-module/cart.ts unitSellingPrice), and rejects conflicts.
 *
 * Interim states the decision defines, until their rule sources exist:
 *  - a free-form line discount is rejected (manual discounts are an org feature, off by
 *    default, designed under #914);
 *  - a non-zero client tax rate is rejected: POS has no tax configuration yet and the
 *    decision forbids guessing one. The item tax classification is Agent-008's track (#801).
 */

import { baseUnitSellingPrice } from "@avuny/contracts"

/** Decimal places of a currency, from Intl (2 when unknown). Same rule as the web money input. */
export function currencyDigits(currency: string): number {
  try {
    return new Intl.NumberFormat("en", { style: "currency", currency }).resolvedOptions().maximumFractionDigits ?? 2
  } catch {
    return 2
  }
}

const trimLeadingZeros = (v: string) => v.replace(/^0+(?=\d)/, "")

/** "12.5" with 2 digits -> "1250". Rounds half up when the value has more places than the currency. */
export function majorToMinor(major: string, digits: number): string | null {
  const v = major.trim()
  if (!/^\d+(\.\d+)?$/.test(v)) return null
  const [whole = "0", frac = ""] = v.split(".")
  if (frac.length <= digits) return trimLeadingZeros(whole + frac.padEnd(digits, "0"))
  const scale = 10n ** BigInt(frac.length - digits)
  const raw = BigInt(whole + frac)
  return trimLeadingZeros(((raw + scale / 2n) / scale).toString())
}

/**
 * Base units per one of `unitId`, read from the active global rules of an organization (#568), or
 * null when no rule connects the two. Rules are stored as "1 from = factor to", so a rule running
 * from the base unit is inverted; a rule running towards it already means base units per one.
 */
export function globalUnitFactor(
  rules: ReadonlyMap<string, string>,
  baseUnitId: string,
  unitId: string
): string | null {
  const fromBase = rules.get(`${baseUnitId}:${unitId}`)
  if (fromBase) return divideDecimal("1", fromBase, 6)
  return rules.get(`${unitId}:${baseUnitId}`) ?? null
}

export interface PosPricingItem {
  id: string
  sellingPrice: string | null
  baseUnitId: string
  unitCollectionId: string
  /** Single-unit items carry a hidden one-unit collection, so the mode decides where a factor may come from. */
  unitMode: string
}

export interface PosPricingContext {
  digits: number
  items: ReadonlyMap<string, PosPricingItem>
  /** item_unit_prices selling price by `${itemId}:${unitId}` (rows only exist for non-base units). */
  unitSellingPrices: ReadonlyMap<string, string | null>
  /** Conversion factor to base units by `${unitCollectionId}:${unitId}`. */
  unitFactors: ReadonlyMap<string, string>
}

export interface PosLineToPrice {
  itemId: string
  unitId: string
  /** Client-sent price per unit, minor units. */
  unitPrice: string
  /** Client-sent fixed line discount, minor units. */
  discountAmount: string
  /** Client-sent tax rate, basis points. */
  taxRateBps: number
}

export type PosLinePricingResult =
  | { ok: true; unitPrice: string; discountAmount: string; taxRateBps: number }
  | { ok: false; code: "POS_SALE_PRICE_NOT_FOUND" | "POS_SALE_PRICE_MISMATCH" | "POS_SALE_DISCOUNT_BLOCKED" | "POS_SALE_TAX_NOT_CONFIGURED" }

/** The server price of one unit in minor units, or null when nothing stored can price it. Mirrors unitSellingPrice. */
export function resolveUnitPriceMinor(item: PosPricingItem, unitId: string, ctx: PosPricingContext): string | null {
  // The base price source is one rule everywhere (bug #995): the item column wins, a stored
  // base row is the fallback. Base rows are not accepted by the write API, but they exist.
  const baseMajor = () => baseUnitSellingPrice(item.sellingPrice, ctx.unitSellingPrices.get(`${item.id}:${item.baseUnitId}`))
  if (unitId === item.baseUnitId) {
    const major = baseMajor()
    return major ? majorToMinor(major, ctx.digits) : null
  }
  const own = ctx.unitSellingPrices.get(`${item.id}:${unitId}`)
  if (own != null) return majorToMinor(own, ctx.digits)
  const base = baseMajor()
  if (!base) return null
  const factor = ctx.unitFactors.get(`${item.unitCollectionId}:${unitId}`)
  if (!factor) return null
  const [pw = "0", pf = ""] = base.split(".")
  const [fw = "0", ff = ""] = factor.split(".")
  if (!/^\d+$/.test(pw + pf + fw + ff || "x")) return null
  const S = 6
  if (ctx.digits > S) return null
  const p = BigInt(pw + pf.slice(0, S).padEnd(S, "0"))
  const f = BigInt(fw + ff.slice(0, S).padEnd(S, "0"))
  const scaled = (p * f) / 10n ** BigInt(S) // price x factor, at 6 places (major units)
  const drop = 10n ** BigInt(S - ctx.digits)
  return trimLeadingZeros(((scaled + drop / 2n) / drop).toString())
}

/** Resolve one sale line against the stored prices, or the reason it is rejected. */
export function pricePosLine(line: PosLineToPrice, ctx: PosPricingContext): PosLinePricingResult {
  if (trimLeadingZeros(line.discountAmount || "0") !== "0") return { ok: false, code: "POS_SALE_DISCOUNT_BLOCKED" }
  if (line.taxRateBps !== 0) return { ok: false, code: "POS_SALE_TAX_NOT_CONFIGURED" }
  const item = ctx.items.get(line.itemId)
  const minor = item ? resolveUnitPriceMinor(item, line.unitId, ctx) : null
  if (minor == null) return { ok: false, code: "POS_SALE_PRICE_NOT_FOUND" }
  if (trimLeadingZeros(line.unitPrice) !== minor) return { ok: false, code: "POS_SALE_PRICE_MISMATCH" }
  return { ok: true, unitPrice: minor, discountAmount: "0", taxRateBps: 0 }
}
