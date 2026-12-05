/**
 * Pure helpers for adjustment lines.
 *
 * A line's direction comes from counted vs system quantity (both decimal
 * strings in the line's unit): counted above system is a gain, below is
 * a loss, equal is no difference (the server rejects a no-difference
 * adjustment outright). The reason's direction must match the line's
 * direction, or the server rejects the whole adjustment with
 * `INVENTORY_ADJUSTMENT_DIRECTION_MISMATCH` — so the form checks this
 * before submitting. All comparisons are exact decimal-string math,
 * never `Number`.
 */

export type LineDirection = 'INCREASE' | 'DECREASE' | 'NONE';

/** Exact comparison of decimal strings: -1, 0 or 1. */
export function compareDecimal(a: string, b: string): number {
  const parse = (value: string) => {
    const negative = value.startsWith('-');
    const unsigned = negative ? value.slice(1) : value;
    const [whole = '0', fraction = ''] = unsigned.split('.');
    return { negative, whole, fraction };
  };
  const left = parse(a);
  const right = parse(b);
  const scale = Math.max(left.fraction.length, right.fraction.length);
  const leftScaled = BigInt(`${left.whole}${left.fraction.padEnd(scale, '0')}`);
  const rightScaled = BigInt(`${right.whole}${right.fraction.padEnd(scale, '0')}`);
  const leftSigned = left.negative ? -leftScaled : leftScaled;
  const rightSigned = right.negative ? -rightScaled : rightScaled;
  if (leftSigned < rightSigned) return -1;
  if (leftSigned > rightSigned) return 1;
  return 0;
}

/** Direction of one counted line, from counted vs system quantity. */
export function lineDirection(counted: string, system: string): LineDirection {
  const cmp = compareDecimal(counted, system);
  if (cmp > 0) return 'INCREASE';
  if (cmp < 0) return 'DECREASE';
  return 'NONE';
}

/** Does the reason's direction allow this line's direction? */
export function reasonAllowsDirection(
  reasonDirection: 'INCREASE' | 'DECREASE' | 'BOTH',
  direction: LineDirection,
): boolean {
  if (direction === 'NONE') return false;
  if (reasonDirection === 'BOTH') return true;
  return reasonDirection === direction;
}

/** A gain line needs a unit cost (minor units per base unit). */
export function isGainLine(counted: string, system: string): boolean {
  return compareDecimal(counted, system) > 0;
}
