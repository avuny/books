/**
 * Exact money helpers for accounting screens. Amounts travel as strings
 * of integer minor units ("500000" = 5,000.00 in a two-decimal currency);
 * totals are summed as BigInt. Nothing here coerces money to Number for
 * display — same approach as `formatDashboardMoney` in the
 * dashboard module, kept local so this feature does not import from
 * another feature.
 */

/** Exact minor-unit formatting. Never coerce money to Number. */
export function formatAccountingMoney(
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
