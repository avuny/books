import { describe, expect, it } from 'vitest';
import {
  formatAccountingMoney,
  fractionDigitsForCurrency,
  parseMajorToMinor,
  sumMinor,
  trialBalanceSigned,
} from '../lib/money';

describe('formatAccountingMoney', () => {
  it('formats minor units exactly, without float coercion', () => {
    expect(formatAccountingMoney('500000', 'EGP', 'en')).toContain('5,000');
    expect(formatAccountingMoney('0', 'EGP', 'en')).toContain('0');
    expect(formatAccountingMoney('-150', 'USD', 'en')).toContain('1.50');
  });

  it('keeps huge values exact (above MAX_SAFE_INTEGER)', () => {
    const big = '9007199254740993';
    expect(formatAccountingMoney(big, 'USD', 'en')).not.toContain('9007199254740992');
    expect(formatAccountingMoney(big, 'USD', 'en')).toContain('90,071,992,547,409.93');
  });

  it('throws on non minor-unit input rather than rendering a wrong figure', () => {
    expect(() => formatAccountingMoney('12.5', 'EGP', 'en')).toThrow();
    expect(() => formatAccountingMoney('', 'EGP', 'en')).toThrow();
  });
});

describe('fractionDigitsForCurrency', () => {
  it('reports 2 for EGP/USD and 0 for JPY', () => {
    expect(fractionDigitsForCurrency('EGP')).toBe(2);
    expect(fractionDigitsForCurrency('USD')).toBe(2);
    expect(fractionDigitsForCurrency('JPY')).toBe(0);
  });
});

describe('parseMajorToMinor', () => {
  it('converts decimals to minor units with exact string math', () => {
    expect(parseMajorToMinor('123.45', 2)).toBe('12345');
    expect(parseMajorToMinor('123', 2)).toBe('12300');
    expect(parseMajorToMinor('.5', 2)).toBe('50');
    expect(parseMajorToMinor('0.01', 2)).toBe('1');
    expect(parseMajorToMinor('007.10', 2)).toBe('710');
  });

  it('rejects too many decimals, signs, letters and empties', () => {
    expect(parseMajorToMinor('1.234', 2)).toBeNull();
    expect(parseMajorToMinor('-5', 2)).toBeNull();
    expect(parseMajorToMinor('12a', 2)).toBeNull();
    expect(parseMajorToMinor('', 2)).toBeNull();
    expect(parseMajorToMinor('1.2.3', 2)).toBeNull();
  });

  it('honours zero-decimal currencies', () => {
    expect(parseMajorToMinor('500', 0)).toBe('500');
    expect(parseMajorToMinor('5.5', 0)).toBeNull();
  });
});

describe('trialBalanceSigned', () => {
  it('nets on the normal side', () => {
    expect(trialBalanceSigned('500000', '100000', 'DEBIT')).toBe('400000');
    expect(trialBalanceSigned('100000', '500000', 'DEBIT')).toBe('-400000');
    expect(trialBalanceSigned('100000', '500000', 'CREDIT')).toBe('400000');
  });
});

describe('sumMinor', () => {
  it('sums exactly', () => {
    expect(sumMinor(['100', '200', '-50'])).toBe('250');
    expect(sumMinor([])).toBe('0');
  });
});
