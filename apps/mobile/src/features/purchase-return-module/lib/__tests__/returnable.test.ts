import { describe, expect, it } from 'vitest';
import {
  divideQty,
  formatQtyScaled,
  isPositiveQty,
  isQtyAtMost,
  parseQtyScaled,
} from '../returnable';

describe('parseQtyScaled / formatQtyScaled', () => {
  it('round-trips quantities', () => {
    expect(formatQtyScaled(parseQtyScaled('10')!)).toBe('10');
    expect(formatQtyScaled(parseQtyScaled('10.5')!)).toBe('10.5');
    expect(formatQtyScaled(parseQtyScaled('0.000001')!)).toBe('0.000001');
    expect(parseQtyScaled('')).toBeNull();
    expect(parseQtyScaled('-1')).toBeNull();
    expect(parseQtyScaled('1.1234567')).toBeNull();
  });
});

describe('divideQty', () => {
  it('converts base quantities to line units', () => {
    expect(divideQty('10', '2')).toBe('5');
    expect(divideQty('10', '3')).toBe('3.333333');
    expect(divideQty('1', '3')).toBe('0.333333');
    expect(divideQty('0', '2')).toBe('0');
    expect(divideQty('10.5', '1')).toBe('10.5');
  });

  it('rejects invalid input and a zero factor', () => {
    expect(divideQty('10', '0')).toBeNull();
    expect(divideQty('abc', '2')).toBeNull();
    expect(divideQty('10', 'x')).toBeNull();
  });
});

describe('isQtyAtMost', () => {
  it('compares quantities exactly', () => {
    expect(isQtyAtMost('5', '5')).toBe(true);
    expect(isQtyAtMost('4.999999', '5')).toBe(true);
    expect(isQtyAtMost('5.000001', '5')).toBe(false);
    expect(isQtyAtMost('x', '5')).toBe(false);
  });
});

describe('isPositiveQty', () => {
  it('accepts positive quantities only', () => {
    expect(isPositiveQty('0.000001')).toBe(true);
    expect(isPositiveQty('0')).toBe(false);
    expect(isPositiveQty('')).toBe(false);
  });
});
