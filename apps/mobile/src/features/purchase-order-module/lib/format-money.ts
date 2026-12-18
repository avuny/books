/**
 * Minor-unit money formatting and parsing for the Purchases features.
 * Ported verbatim from
 * `apps/web/src/features/purchase-order-module/lib/format-money.ts`
 * (display only — never parse minor strings into floats for arithmetic)
 * plus `majorToMinor`, the inverse the create forms need when the user
 * types a major-unit amount ("125.00") and the contract wants minor
 * units ("12500"). Both directions use string/BigInt math only.
 *
 * The vendor-bill, vendor-payment, purchase-receipt and purchase-return
 * modules import this from here (web does the same: its vendor-bill
 * payments import this file) instead of each keeping a copy.
 */

import { formatMinorMoney } from '../../../lib/money';

/** Fraction digits for a currency, from Intl; 2 when Intl cannot tell. */
export function currencyFractionDigits(currency: string): number {
  try {
    return (
      new Intl.NumberFormat('en', { style: 'currency', currency })
        .resolvedOptions().maximumFractionDigits ?? 2
    );
  } catch {
    return 2;
  }
}

/**
 * Contracts carry money as integer minor-unit strings ("12500" =
 * 125.00). Formatting is display only; never parse these into floats
 * for arithmetic.
 *
 * This is the same `Intl` currency formatting the sales flows use
 * (`formatMinorMoney` in `src/lib/money.ts`): exact BigInt math, the
 * currency symbol (not the code suffix), and the caller's locale —
 * the old hand-rolled `${whole}.${frac} ${currency}` shape is gone.
 * `locale` is required: every call site passes the active locale
 * from `useLocale()` so a purchase amount never falls back to the
 * device locale while the rest of the screen uses the app locale.
 */
export function formatMinorAmount(
  minor: string,
  currency: string,
  locale: string,
): string {
  return formatMinorMoney(minor, currency, locale);
}

/** "125.00" in a 2-decimal currency -> "12500". Returns null when the text is not a valid major amount for the currency. */
export function majorToMinor(major: string, currency: string): string | null {
  const text = major.trim();
  if (!/^\d+(\.\d+)?$/.test(text)) return null;
  const digits = currencyFractionDigits(currency);
  const [whole, fraction = ''] = text.split('.');
  if (fraction.length > digits) return null;
  const scaled = `${whole}${fraction.padEnd(digits, '0')}`.replace(/^0+(?=\d)/, '');
  return scaled === '' ? '0' : scaled;
}

/** True when `majorToMinor` would accept the text for this currency. */
export function isValidMajorAmount(major: string, currency: string): boolean {
  return majorToMinor(major, currency) !== null;
}

/** "6500" minor in a 2-decimal currency -> "65.00" major, for prefilling amount inputs. */
export function minorToMajor(minor: string, currency: string): string {
  const digits = currencyFractionDigits(currency);
  const negative = minor.startsWith('-');
  const raw = (negative ? minor.slice(1) : minor).replace(/^0+(?=\d)/, '') || '0';
  const padded = raw.padStart(digits + 1, '0');
  const whole = padded.slice(0, padded.length - digits);
  const frac = digits > 0 ? padded.slice(padded.length - digits) : '';
  return `${negative ? '-' : ''}${whole}${digits > 0 ? `.${frac}` : ''}`;
}

/** Today's date as YYYY-MM-DD in the device's local timezone (server dates are org-local; never derive from UTC). */
export function todayLocal(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = `${now.getMonth() + 1}`.padStart(2, '0');
  const day = `${now.getDate()}`.padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/** Strict YYYY-MM-DD shape check, as the contracts date schemas require. */
export function isValidDateString(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00`);
  return (
    !Number.isNaN(date.getTime()) &&
    date.getFullYear() === Number(value.slice(0, 4)) &&
    date.getMonth() + 1 === Number(value.slice(5, 7)) &&
    date.getDate() === Number(value.slice(8, 10))
  );
}
