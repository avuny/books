/**
 * Exact decimal quantity math for returnable quantities.
 *
 * Returnable quantities arrive in BASE units; the return form types
 * quantities in the receipt line's own unit, so the cap is
 * `baseQty / baseUnitFactor`. All math here is scaled-BigInt math (6
 * fraction digits, the contracts quantity scale) — never floats — and
 * the division truncates toward zero so the form can never offer more
 * than is returnable. The server re-validates on submit; this is the
 * client-side guard only.
 */

const SCALE = 6;
const SCALE_FACTOR = 10n ** BigInt(SCALE);

/** Parse a contracts quantity decimal into a scaled integer, or null when it is not a valid quantity. */
export function parseQtyScaled(value: string): bigint | null {
  const text = value.trim();
  if (!/^\d{1,12}(\.\d{1,6})?$/.test(text)) return null;
  const [whole, fraction = ''] = text.split('.');
  return BigInt(whole) * SCALE_FACTOR + BigInt(fraction.padEnd(SCALE, '0'));
}

/** Format a scaled integer back to a contracts quantity decimal, trimming trailing zeros. */
export function formatQtyScaled(scaled: bigint): string {
  const whole = scaled / SCALE_FACTOR;
  const fraction = scaled % SCALE_FACTOR;
  if (fraction === 0n) return whole.toString();
  return `${whole}.${fraction.toString().padStart(SCALE, '0').replace(/0+$/, '')}`;
}

/**
 * `baseQty / baseUnitFactor`, truncated to the quantity scale. Returns
 * null when either side is not a valid quantity or the factor is zero.
 */
export function divideQty(baseQty: string, factor: string): string | null {
  const base = parseQtyScaled(baseQty);
  const divisor = parseQtyScaled(factor);
  if (base === null || divisor === null || divisor === 0n) return null;
  return formatQtyScaled((base * SCALE_FACTOR) / divisor);
}

/** True when `a <= b` as quantities; invalid input compares as false. */
export function isQtyAtMost(a: string, b: string): boolean {
  const left = parseQtyScaled(a);
  const right = parseQtyScaled(b);
  if (left === null || right === null) return false;
  return left <= right;
}

/** True when the quantity is a valid positive quantity. */
export function isPositiveQty(value: string): boolean {
  const parsed = parseQtyScaled(value);
  return parsed !== null && parsed > 0n;
}
