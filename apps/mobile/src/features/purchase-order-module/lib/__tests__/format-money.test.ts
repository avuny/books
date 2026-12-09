import { describe, expect, it } from 'vitest';
import {
  currencyFractionDigits,
  formatMinorAmount,
  isValidDateString,
  isValidMajorAmount,
  majorToMinor,
  minorToMajor,
} from '../format-money';

describe('formatMinorAmount', () => {
  it('formats minor units with the Intl currency style, like formatMinorMoney', () => {
    expect(formatMinorAmount('12500', 'USD', 'en')).toBe('$125.00');
    expect(formatMinorAmount('1250000', 'USD', 'en')).toBe('$12,500.00');
    expect(formatMinorAmount('0', 'USD', 'en')).toBe('$0.00');
    expect(formatMinorAmount('-500', 'EUR', 'en')).toBe('-€5.00');
  });

  it('handles zero-decimal currencies', () => {
    expect(formatMinorAmount('12500', 'JPY', 'en')).toBe('¥12,500');
  });

  it('handles very large amounts without float precision loss', () => {
    expect(formatMinorAmount('9007199254740993123', 'USD', 'en')).toBe(
      '$90,071,992,547,409,931.23',
    );
  });
});

describe('currencyFractionDigits', () => {
  it('returns 2 for USD, 0 for JPY, 2 for an unknown currency', () => {
    expect(currencyFractionDigits('USD')).toBe(2);
    expect(currencyFractionDigits('JPY')).toBe(0);
    expect(currencyFractionDigits('XXX')).toBe(2);
  });
});

describe('majorToMinor', () => {
  it('scales major amounts to minor units', () => {
    expect(majorToMinor('125.00', 'USD')).toBe('12500');
    expect(majorToMinor('125', 'USD')).toBe('12500');
    expect(majorToMinor('0.5', 'USD')).toBe('50');
    expect(majorToMinor('0', 'USD')).toBe('0');
    expect(majorToMinor('12500', 'JPY')).toBe('12500');
  });

  it('rejects text that is not a valid major amount', () => {
    expect(majorToMinor('', 'USD')).toBeNull();
    expect(majorToMinor('12.5.0', 'USD')).toBeNull();
    expect(majorToMinor('-5', 'USD')).toBeNull();
    expect(majorToMinor('abc', 'USD')).toBeNull();
    // More fraction digits than the currency allows.
    expect(majorToMinor('1.234', 'USD')).toBeNull();
    expect(majorToMinor('1.5', 'JPY')).toBeNull();
  });
});

describe('minorToMajor', () => {
  it('scales minor units back to major amounts', () => {
    expect(minorToMajor('12500', 'USD')).toBe('125.00');
    expect(minorToMajor('50', 'USD')).toBe('0.50');
    expect(minorToMajor('0', 'USD')).toBe('0.00');
    expect(minorToMajor('-500', 'USD')).toBe('-5.00');
    expect(minorToMajor('12500', 'JPY')).toBe('12500');
  });

  it('round-trips with majorToMinor', () => {
    expect(majorToMinor(minorToMajor('6500', 'USD'), 'USD')).toBe('6500');
  });
});

describe('isValidMajorAmount', () => {
  it('accepts valid amounts and rejects the rest', () => {
    expect(isValidMajorAmount('10.25', 'USD')).toBe(true);
    expect(isValidMajorAmount('10.255', 'USD')).toBe(false);
  });
});

describe('isValidDateString', () => {
  it('accepts real YYYY-MM-DD dates and rejects the rest', () => {
    expect(isValidDateString('2026-12-01')).toBe(true);
    expect(isValidDateString('2026-02-30')).toBe(false);
    expect(isValidDateString('2026-13-01')).toBe(false);
    expect(isValidDateString('01/12/2026')).toBe(false);
    expect(isValidDateString('')).toBe(false);
  });
});
