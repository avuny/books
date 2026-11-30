/**
 * POS + pending-payment helpers. Pure functions — no I/O, unit-testable.
 *
 * Capture vs posting: the phone CAPTURES sales as pending invoice +
 * pending payment (never Paid) and stock as append-only movements /
 * reservations. Posting is server-only, on replay.
 */

/** A pending offline payment is a promise, like Square: 72-hour hard expiry. */
export const PENDING_PAYMENT_EXPIRY_MS = 72 * 60 * 60 * 1000;

export function paymentExpiresAt(capturedAt: string | Date): Date {
  const base = capturedAt instanceof Date ? capturedAt : new Date(capturedAt);
  return new Date(base.getTime() + PENDING_PAYMENT_EXPIRY_MS);
}

export function isPaymentCaptureExpired(
  capturedAt: string | Date,
  now: Date = new Date(),
): boolean {
  return now.getTime() >= paymentExpiresAt(capturedAt).getTime();
}

/**
 * Local available stock = server stock minus pending reservations.
 * Decimal strings, base unit, up to 6dp — never JS floats (money and
 * stock are exact). Returns "0" when reservations exceed stock
 * (the phone must not sell what is not there; the server re-checks
 * at replay and fails the capture visibly if stock is gone).
 */
function parseDecimal(value: string): { scaled: bigint; scale: number } {
  const [whole = '0', frac = ''] = value.split('.');
  const scale = 6;
  const padded = (frac + '000000').slice(0, scale);
  return { scaled: BigInt(`${whole}${padded}`), scale };
}

export function localAvailableQty(onHand: string, pendingReserved: string): string {
  const a = parseDecimal(onHand);
  const b = parseDecimal(pendingReserved);
  let diff = a.scaled - b.scaled;
  if (diff < 0n) diff = 0n;
  const whole = diff / 1_000_000n;
  const frac = (diff % 1_000_000n).toString().padStart(6, '0').replace(/0+$/, '');
  return frac ? `${whole}.${frac}` : `${whole}`;
}

/** True when a capture is still a live promise (not expired, not failed). */
export function isPendingPaymentLive(capturedAt: string | Date, now: Date = new Date()): boolean {
  return !isPaymentCaptureExpired(capturedAt, now);
}
