/** Payment method constants: the organisation-configurable, country-aware method catalogue (Treasury SPEC 2.6, F2 #670). */
import { ACCOUNTING_PAYMENT_METHODS } from "../accounting/schemas.js"

/**
 * Contracts-owned method families (SPEC 2.6). A family groups methods for display and
 * policy; it is NOT the list of methods. Individual methods are stable text keys
 * (PAYMENT_METHOD_KEY_REGEX) defined by country packs and organisations, never a
 * TypeScript or PostgreSQL enum (SPEC 5.2).
 */
export const PAYMENT_METHOD_FAMILIES = [
  "cash",
  "bank_transfer",
  "card",
  "mobile_wallet",
  "cheque",
  "payment_provider",
  "voucher",
  "other",
] as const
export type PaymentMethodFamily = (typeof PAYMENT_METHOD_FAMILIES)[number]

/** Which way money moves for a method: `in` = received, `out` = paid, `both` = either. */
export const PAYMENT_METHOD_DIRECTIONS = ["in", "out", "both"] as const
export type PaymentMethodDirection = (typeof PAYMENT_METHOD_DIRECTIONS)[number]

/** Where a method may be offered (SPEC 2.6: POS, web, back office, portal). */
export const PAYMENT_METHOD_CHANNELS = ["pos", "web", "back_office", "portal"] as const
export type PaymentMethodChannel = (typeof PAYMENT_METHOD_CHANNELS)[number]

/** A method is confirmed by a person, or only by a verified provider event (SPEC 2.6). */
export const PAYMENT_METHOD_CONFIRMATION_POLICIES = ["manual", "provider"] as const
export type PaymentMethodConfirmationPolicy =
  (typeof PAYMENT_METHOD_CONFIRMATION_POLICIES)[number]

/**
 * Stable method key: lowercase slug, e.g. "cash", "instapay", "fawry_reference".
 * Keys are data (country packs, organisation customs), so this is a format rule,
 * never a list of allowed values. (ck_payment_method_definition_key_fmt,
 * ck_organization_payment_method_key_fmt)
 */
export const PAYMENT_METHOD_KEY_REGEX = /^[a-z][a-z0-9_-]*$/
export const PAYMENT_METHOD_KEY_MAX_LENGTH = 64 // ck_payment_method_definition_text_len, ck_organization_payment_method_text_len

/** ISO 3166-1 alpha-2, stored independently of UI locale (SPEC 10.1). Null = generic pack. */
export const PAYMENT_METHOD_COUNTRY_CODE_REGEX = /^[A-Z]{2}$/

export const PAYMENT_METHOD_LABEL_MAX_LENGTH = 100 // ck_payment_method_definition_text_len, ck_organization_payment_method_text_len
export const PAYMENT_METHOD_PROVIDER_KEY_MAX_LENGTH = 64 // ck_payment_method_definition_text_len, ck_organization_payment_method_text_len

/**
 * The legacy two-value method world that predates the catalogue: the Postgres enums
 * `customer_payment_method` / `vendor_payment_method` and the posting schemas all draw
 * on this list. F2 does not change it; converting those columns to catalogue keys is
 * F3 work behind a compatibility migration (SPEC 2.5). A catalogue method may declare
 * a projection onto this list (see `legacyMethod` in schemas.ts) or none at all.
 */
export const PAYMENT_METHOD_LEGACY_METHODS = ACCOUNTING_PAYMENT_METHODS
export type PaymentMethodLegacyMethod = (typeof PAYMENT_METHOD_LEGACY_METHODS)[number]

export const PAYMENT_METHOD_AUDIT_EVENTS = {
  CREATED: "payment_method.created",
  UPDATED: "payment_method.updated",
  ENABLED: "payment_method.enabled",
  DISABLED: "payment_method.disabled",
} as const
