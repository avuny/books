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
 * Grouping for the locale: separator and digits per group, read off the
 * formatter's own output for a sample number. Never the amount itself, so
 * no BigInt reaches Intl.
 */
function groupingFor(formatter: Intl.NumberFormat): {
  separator: string;
  size: number;
} | null {
  const parts = formatter.formatToParts(1234567);
  const separator = parts.find((part) => part.type === 'group')?.value;
  if (!separator) return null;
  // The last integer segment of a grouped sample is one full group.
  const segments = parts
    .filter((part) => part.type === 'integer')
    .map((part) => part.value);
  const size = segments.length > 1 ? segments[segments.length - 1].length : 0;
  return size > 0 ? { separator, size } : null;
}

/** `1234567` -> `1,234,567` for the locale's separator and group size. */
function groupDigits(
  digits: string,
  grouping: { separator: string; size: number } | null,
): string {
  if (!grouping) return digits;
  const groups: string[] = [];
  for (let end = digits.length; end > 0; end -= grouping.size) {
    groups.unshift(digits.slice(Math.max(0, end - grouping.size), end));
  }
  return groups.join(grouping.separator);
}

/**
 * Exact minor-unit formatting. Never coerce money to Number, even above
 * MAX_SAFE_INTEGER.
 *
 * The digits come from BigInt; Intl is used only for the currency symbol,
 * the sign and the grouping separator, taken from a one-unit sample. That
 * is deliberate: Hermes converts a BigInt argument to a number and throws
 * `TypeError: Cannot convert BigInt to number`, which crashed the dashboard
 * on the Android preview (capture run 48544233541) while every Node unit
 * test passed, because V8 accepts a BigInt there. The guard test below
 * makes the formatter reject a BigInt the way Hermes does.
 *
 * `formatDashboardMoney` and `formatAccountingMoney` delegate here; they
 * were the same function three times over.
 */
/** Languages whose script runs right to left, so an LTR run needs isolating. */
const RTL_LANGUAGES = new Set(['ar', 'fa', 'he', 'ur']);

/** True when the language's paragraph direction is right to left. */
export function isRtlLanguage(language: string): boolean {
  return RTL_LANGUAGES.has(language.split('-')[0]!.toLowerCase());
}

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
  const negative = amount < 0n;
  const grouped = groupDigits(major.toString(), groupingFor(formatter));
  // A one-unit sample carries the locale's layout: symbol, sign, decimal
  // separator and spacing. Every digit in it is replaced below.
  const text = formatter
    .formatToParts(negative ? -1 : 1)
    .map((part) => {
      if (part.type === 'integer') return grouped;
      if (part.type === 'fraction') return fraction;
      return part.value;
    })
    .join('');
  // In an RTL paragraph the currency symbol is bidi class ET and detaches from
  // the number, so an Arabic total reads "$US 0.00" with the symbol thrown to
  // the far end. A left-to-right isolate (LRI ... PDI) keeps the whole amount
  // one LTR run in its own order, which is what a number inside Arabic text
  // needs. It is added only for RTL languages, so every existing LTR output is
  // byte-identical to what it was.
  return isRtlLanguage(language) ? `\u2066${text}\u2069` : text;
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
