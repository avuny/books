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

  it('isolates an RTL amount so the currency symbol cannot detach from the number', () => {
    // In an Arabic paragraph the symbol is bidi class ET: without isolation the
    // trailing "$US" jumps to the far end of the line and the total reads
    // backwards. LRI (U+2066) ... PDI (U+2069) keeps the amount one LTR run.
    const ar = formatMinorMoney('0', 'USD', 'ar');
    expect(ar.startsWith('\u2066')).toBe(true);
    expect(ar.endsWith('\u2069')).toBe(true);
    // The isolate wraps the amount and nothing else: no marker leaks into the
    // text, and the digits are still the ones we formatted.
    const inner = ar.slice(1, -1);
    expect(inner.includes('\u2066')).toBe(false);
    expect(inner.includes('\u2069')).toBe(false);
    expect(inner).toContain('0');
    // Every LTR output is unchanged, which is what keeps the assertions above
    // byte-identical.
    expect(formatMinorMoney('12550', 'USD', 'en')).toBe('$125.50');
    expect(formatMinorMoney('12550', 'USD', 'en').includes('\u2066')).toBe(false);
  });

  it('never hands a BigInt to Intl, which is what Hermes rejects', () => {
    // Hermes converts the formatter's argument to a number and throws
    // `TypeError: Cannot convert BigInt to number`. V8 accepts a BigInt there,
    // so the exact-digit assertions above passed in Node while the Android
    // preview crashed on the dashboard (capture run 48544233541). This makes
    // Node reject a BigInt the way Hermes does, for the duration of one call.
    const original = Intl.NumberFormat.prototype.formatToParts;
    Intl.NumberFormat.prototype.formatToParts = function (
      this: Intl.NumberFormat,
      value: number | bigint,
    ) {
      if (typeof value === 'bigint') {
        throw new TypeError('Cannot convert BigInt to number');
      }
      return original.call(this, value);
    } as typeof original;
    try {
      expect(formatMinorMoney('900719925474099301', 'USD', 'en')).toBe(
        '$9,007,199,254,740,993.01',
      );
    } finally {
      Intl.NumberFormat.prototype.formatToParts = original;
    }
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
