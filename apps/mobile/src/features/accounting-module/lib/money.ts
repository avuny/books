/**
 * Exact money helpers for accounting screens. Amounts travel as strings
 * of integer minor units ("500000" = 5,000.00 in a two-decimal currency);
 * totals are summed as BigInt. Nothing here coerces money to Number for
 * display: formatting delegates to the shared formatter in
 * `src/lib/money.ts`, which this file used to duplicate.
 */

import { formatMinorMoney } from '../../../lib/money';


/**
 * Exact minor-unit formatting. Never coerces money to Number, and never
 * hands a BigInt to Intl (Hermes throws `Cannot convert BigInt to number`,
 * which is what crashed the Android preview). Delegates to the shared
 * formatter in `src/lib/money.ts`, which this file used to duplicate; the
 * name stays for the accounting screens' callers.
 */
export const formatAccountingMoney = formatMinorMoney;

/** Fraction digits for a currency, from platform locale data. */
export function fractionDigitsForCurrency(currency: string): number {
  const formatter = new Intl.NumberFormat('en-u-nu-latn', {
    style: 'currency',
    currency,
  });
  return formatter.resolvedOptions().maximumFractionDigits ?? 2;
}

/**
 * Parse a decimal major-unit amount typed by the user ("123.45", "123",
 * ".5") into an integer minor-unit string ("12345"). Exact string math,
 * no floats. Returns `null` when the input is not a valid non-negative
 * decimal with at most `fractionDigits` decimal places.
 */
export function parseMajorToMinor(
  input: string,
  fractionDigits: number,
): string | null {
  const trimmed = input.trim();
  if (trimmed === '') return null;
  if (!/^\d*(\.\d*)?$/.test(trimmed)) return null;
  const [wholePart = '', fractionPart = ''] = trimmed.split('.');
  if (fractionPart.length > fractionDigits) return null;
  const whole = wholePart === '' ? '0' : wholePart.replace(/^0+(?=\d)/, '');
  const fraction = fractionPart.padEnd(fractionDigits, '0');
  const minor = `${whole}${fraction}`.replace(/^0+(?=\d)/, '');
  return minor === '' ? '0' : minor;
}

/** Signed minor-unit balance of one trial-balance row, on the account's normal side. */
export function trialBalanceSigned(
  debit: string,
  credit: string,
  normalBalance: 'DEBIT' | 'CREDIT',
): string {
  const d = BigInt(debit);
  const c = BigInt(credit);
  const net = normalBalance === 'DEBIT' ? d - c : c - d;
  return net.toString();
}

/** Sum of signed minor-unit amounts, exact. */
export function sumMinor(values: readonly string[]): string {
  return values.reduce((acc, v) => acc + BigInt(v), 0n).toString();
}
