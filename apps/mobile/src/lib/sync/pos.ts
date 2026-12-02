/**
 * POS + pending-payment helpers — re-exported from `@avuny/sync`.
 * Pure functions, no I/O. Host-free: this file configures nothing.
 */
export {
  PENDING_PAYMENT_EXPIRY_MS,
  isPaymentCaptureExpired,
  isPendingPaymentLive,
  localAvailableQty,
  paymentExpiresAt,
} from '@avuny/sync';
