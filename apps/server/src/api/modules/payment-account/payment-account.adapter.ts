/**
 * Re-export shim: the shared payment-account boundary replaced the per-module adapter
 * (F1, issue #669). Existing imports keep working; new code imports the boundary.
 */
export {
  withPaymentAccountDefaults,
  PAYMENT_ACCOUNTS_FEATURE,
} from "./payment-account.boundary.js"
