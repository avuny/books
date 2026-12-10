/**
 * Money + date formatting for sales features. Pure functions — no I/O,
 * unit-testable.
 *
 * Ported from the web (`apps/web/src/features/sales-order-module/lib/
 * money-input.ts`) and from the dashboard module's
 * `formatDashboardMoney` (`apps/mobile/src/features/dashboard-module/
 * dashboard-api.ts` — same exact-BigInt formatting, duplicated here
 * rather than importing across features). Money is always an exact
 * integer minor-unit string; it is never coerced to Number for
 * display. Dates use Intl with the current locale, never a
 * hand-rolled format.
 */

/** Decimal places of a currency, from Intl (2 when unknown). */
export function currencyDigits(currency: string): number {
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
 * Convert what a user types ("125.5", "1,200") into integer minor units
 * as a string ("12550"). Pure string math, so no float rounding.
 * Returns null for anything that is not a plain non-negative decimal
 * within `digits` places.
 */
export function toMinorUnits(input: string, digits: number): string | null {
  const cleaned = input.trim().replace(/,/g, '');
  if (!/^\d+(\.\d+)?$/.test(cleaned)) return null;
  const [whole = '0', frac = ''] = cleaned.split('.');
  if (frac.length > digits) return null;
  const minor = (whole + frac.padEnd(digits, '0')).replace(/^0+(?=\d)/, '');
  return minor;
}

/** Integer minor units ("12550") back to the decimal a user edits ("125.50"). */
export function fromMinorUnits(minor: string, digits: number): string {
  if (digits <= 0) return minor;
  const padded = minor.padStart(digits + 1, '0');
  return `${padded.slice(0, -digits)}.${padded.slice(-digits)}`;
}

/**
 * Convert a percentage a user types ("14", "7.5") into integer basis
 * points (1400). Accepts 0 to 100 with at most two decimals; null
 * otherwise. Empty input means 0.
 */
export function percentToBps(input: string): number | null {
  const cleaned = input.trim();
  if (cleaned === '') return 0;
  if (!/^\d{1,3}(\.\d{1,2})?$/.test(cleaned)) return null;
  const [whole = '0', frac = ''] = cleaned.split('.');
  const bps = Number(whole) * 100 + Number(frac.padEnd(2, '0'));
  return bps > 10000 ? null : bps;
}

/** Basis points back to the percentage shown in the UI (1400 -> "14", 750 -> "7.5"). */
export function bpsToPercent(bps: number): string {
  const whole = Math.trunc(bps / 100);
  const frac = String(bps % 100).padStart(2, '0').replace(/0+$/, '');
  return frac ? `${whole}.${frac}` : String(whole);
}

/**
 * Exact minor-unit formatting. Never coerce money to Number, even
 * above MAX_SAFE_INTEGER. Mirrors `formatDashboardMoney`.
 */
export function formatMinorMoney(
  value: string,
  currency: string,
  language: string,
): string {
  if (!/^-?\d+$/.test(value)) throw new Error('Invalid minor-unit amount');
  const amount = BigInt(value);
  const locale = `${language.split('-')[0]}-u-nu-latn`;
  const formatter = new Intl.NumberFormat(locale, {
    style: 'currency',
    currency,
  });
  const digits = formatter.resolvedOptions().maximumFractionDigits ?? 2;
  const scale = 10n ** BigInt(digits);
  const absolute = amount < 0n ? -amount : amount;
  const major = absolute / scale;
  const fraction = (absolute % scale).toString().padStart(digits, '0');
  const signed = amount < 0n ? -(major || 1n) : major;
  return formatter
    .formatToParts(signed)
    .map((part) => {
      if (part.type === 'fraction') return fraction;
      if (part.type === 'integer' && major === 0n) return '0';
      return part.value;
    })
    .join('');
}

/** A YYYY-MM-DD date (or ISO datetime) as a medium locale date; the raw string back when unparseable. */
export function formatDate(value: string, language: string): string {
  const date = new Date(value.length === 10 ? `${value}T00:00:00` : value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat(language, { dateStyle: 'medium' }).format(
    date,
  );
}

/** An ISO datetime as a medium locale date + short time; the raw string back when unparseable. */
export function formatDateTime(value: string, language: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat(language, {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(date);
}
