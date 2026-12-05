import { describe, expect, it } from 'vitest';
import {
  bpsToPercent,
  currencyDigits,
  formatDate,
  formatDateTime,
  formatMinorMoney,
  fromMinorUnits,
  percentToBps,
  toMinorUnits,
} from '../../lib/money';

describe('money input conversions', () => {
  it('converts typed decimals to exact minor units', () => {
    expect(toMinorUnits('125.50', 2)).toBe('12550');
    expect(toMinorUnits('1,200', 2)).toBe('120000');
    expect(toMinorUnits('0', 2)).toBe('0');
    expect(toMinorUnits('5', 0)).toBe('5');
  });

  it('rejects non-decimals and too many fraction digits', () => {
    expect(toMinorUnits('12.345', 2)).toBeNull();
    expect(toMinorUnits('-5', 2)).toBeNull();
    expect(toMinorUnits('abc', 2)).toBeNull();
    expect(toMinorUnits('', 2)).toBeNull();
  });

  it('round-trips minor units back to decimals', () => {
    expect(fromMinorUnits('12550', 2)).toBe('125.50');
    expect(fromMinorUnits('5', 0)).toBe('5');
    expect(fromMinorUnits('50', 2)).toBe('0.50');
  });

  it('converts percentages to basis points', () => {
    expect(percentToBps('14')).toBe(1400);
    expect(percentToBps('7.5')).toBe(750);
    expect(percentToBps('')).toBe(0);
    expect(percentToBps('100.01')).toBeNull();
    expect(percentToBps('abc')).toBeNull();
  });

  it('converts basis points back to percentages', () => {
    expect(bpsToPercent(1400)).toBe('14');
    expect(bpsToPercent(750)).toBe('7.5');
    expect(bpsToPercent(0)).toBe('0');
  });

  it('reads currency digits from Intl', () => {
    expect(currencyDigits('USD')).toBe(2);
    expect(currencyDigits('JPY')).toBe(0);
    expect(currencyDigits('XXX')).toBe(2);
  });
});

describe('money formatting', () => {
  it('formats minor units exactly, even above MAX_SAFE_INTEGER', () => {
    expect(formatMinorMoney('12550', 'USD', 'en')).toBe('$125.50');
    expect(formatMinorMoney('9007199254740993', 'USD', 'en')).toBe(
      '$90,071,992,547,409.93',
    );
    expect(formatMinorMoney('-500', 'USD', 'en')).toBe('-$5.00');
    expect(formatMinorMoney('0', 'USD', 'en')).toBe('$0.00');
  });

  it('throws on non-integer input instead of rendering a wrong value', () => {
    expect(() => formatMinorMoney('12.5', 'USD', 'en')).toThrow();
  });
});

describe('date formatting', () => {
  it('formats YYYY-MM-DD dates and ISO datetimes', () => {
    expect(formatDate('2026-12-01', 'en')).toBe('Dec 1, 2026');
    expect(formatDateTime('2026-12-01T10:30:00.000Z', 'en')).toContain(
      'Dec 1, 2026',
    );
  });

  it('returns the raw string when unparseable', () => {
    expect(formatDate('not-a-date', 'en')).toBe('not-a-date');
  });
});
