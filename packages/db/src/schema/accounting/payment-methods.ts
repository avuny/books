import { sql } from "drizzle-orm"
import {
  boolean,
  check,
  index,
  pgTable,
  text,
  uniqueIndex,
} from "drizzle-orm/pg-core"
import {
  PAYMENT_METHOD_CHANNELS,
  PAYMENT_METHOD_CONFIRMATION_POLICIES,
  PAYMENT_METHOD_COUNTRY_CODE_REGEX,
  PAYMENT_METHOD_DIRECTIONS,
  PAYMENT_METHOD_FAMILIES,
  PAYMENT_METHOD_KEY_MAX_LENGTH,
  PAYMENT_METHOD_KEY_REGEX,
  PAYMENT_METHOD_LABEL_MAX_LENGTH,
  PAYMENT_METHOD_LEGACY_METHODS,
  PAYMENT_METHOD_PROVIDER_KEY_MAX_LENGTH,
} from "@avuny/contracts/payment-method"
import { PAYMENT_ACCOUNT_KINDS } from "@avuny/contracts/payment-account"
import { lengthBetween, matchesRegex, pk, timestamps } from "../_helpers.js"
import { orgRef } from "../organization/organizations.js"

const inList = (values: readonly string[]) =>
  sql.raw(values.map((v) => `'${v}'`).join(", "))
const arrayOf = (values: readonly string[]) =>
  sql.raw(`ARRAY[${values.map((v) => `'${v}'`).join(", ")}]::text[]`)

/**
 * PAYMENT_METHOD_DEFINITIONS: the country method catalogue (Treasury SPEC 2.6, 5.2, 10).
 * Global reference data, not tenant data: no org_id, so RLS does not apply; every
 * organization reads the same packs. Rows are synced from the pack definitions in
 * @avuny/contracts (`PAYMENT_METHOD_PACKS`) by the seed; a null country_code is the
 * generic pack. The method key is text with a format check, never a Postgres enum:
 * a new country method is a new row, not a migration (SPEC 5.2).
 * Integrity: one row per (country, key) — two partial unique indexes because a null
 * country must still be unique per key; family/direction/policy/legacy values are
 * checked against the contracts lists; channel and account-kind arrays must be
 * subsets of the contracts lists.
 * Not expressible here: that an organisation's copy stays in step with a changed
 * pack (the service decides; historical documents keep their own snapshot anyway).
 */
export const paymentMethodDefinitions = pgTable(
  "payment_method_definitions",
  {
    id: pk(),
    methodKey: text("method_key").notNull(),
    countryCode: text("country_code"),
    family: text("family").notNull(),
    direction: text("direction").notNull(),
    channels: text("channels").array().notNull(),
    labelEn: text("label_en").notNull(),
    labelAr: text("label_ar").notNull(),
    referenceRequired: boolean("reference_required").notNull().default(false),
    confirmationPolicy: text("confirmation_policy").notNull().default("manual"),
    eligibleAccountKinds: text("eligible_account_kinds").array().notNull(),
    legacyMethod: text("legacy_method"),
    providerKey: text("provider_key"),
    isActive: boolean("is_active").notNull().default(true),
    ...timestamps(),
  },
  (t) => [
    uniqueIndex("ux_payment_method_definition_country_key")
      .on(t.countryCode, t.methodKey)
      .where(sql`${t.countryCode} is not null`),
    uniqueIndex("ux_payment_method_definition_generic_key")
      .on(t.methodKey)
      .where(sql`${t.countryCode} is null`),
    index("ix_payment_method_definition_country").on(t.countryCode),
    check(
      "ck_payment_method_definition_key_fmt",
      matchesRegex(t.methodKey, PAYMENT_METHOD_KEY_REGEX.source)
    ),
    check(
      "ck_payment_method_definition_text_len",
      sql`${lengthBetween(t.methodKey, 1, PAYMENT_METHOD_KEY_MAX_LENGTH)} and ${lengthBetween(t.labelEn, 1, PAYMENT_METHOD_LABEL_MAX_LENGTH)} and ${lengthBetween(t.labelAr, 1, PAYMENT_METHOD_LABEL_MAX_LENGTH)} and (${t.providerKey} is null or ${lengthBetween(t.providerKey, 1, PAYMENT_METHOD_PROVIDER_KEY_MAX_LENGTH)})`
    ),
    check(
      "ck_payment_method_definition_country_code",
      sql`${t.countryCode} is null or ${matchesRegex(t.countryCode, PAYMENT_METHOD_COUNTRY_CODE_REGEX.source)}`
    ),
    check(
      "ck_payment_method_definition_family",
      sql`${t.family} in (${inList(PAYMENT_METHOD_FAMILIES)})`
    ),
    check(
      "ck_payment_method_definition_direction",
      sql`${t.direction} in (${inList(PAYMENT_METHOD_DIRECTIONS)})`
    ),
    check(
      "ck_payment_method_definition_confirmation_policy",
      sql`${t.confirmationPolicy} in (${inList(PAYMENT_METHOD_CONFIRMATION_POLICIES)})`
    ),
    check(
      "ck_payment_method_definition_legacy_method",
      sql`${t.legacyMethod} is null or ${t.legacyMethod} in (${inList(PAYMENT_METHOD_LEGACY_METHODS)})`
    ),
    check(
      "ck_payment_method_definition_channels",
      sql`${t.channels} <@ ${arrayOf(PAYMENT_METHOD_CHANNELS)} and cardinality(${t.channels}) >= 1`
    ),
    check(
      "ck_payment_method_definition_eligible_kinds",
      sql`${t.eligibleAccountKinds} <@ ${arrayOf(PAYMENT_ACCOUNT_KINDS)} and cardinality(${t.eligibleAccountKinds}) >= 1`
    ),
  ]
)
export type PaymentMethodDefinition = typeof paymentMethodDefinitions.$inferSelect
export type NewPaymentMethodDefinition = typeof paymentMethodDefinitions.$inferInsert

/**
 * ORGANIZATION_PAYMENT_METHODS: one organization's payment methods (Treasury SPEC 5.2).
 * Flow: an admin enables methods suggested by the organization's country pack (rows
 * copied from PAYMENT_METHOD_DEFINITIONS) or adds a custom method (is_custom); the
 * resolver reads this table for every new payment. Disabling (enabled = false) blocks
 * new use only — historical payments store the method key plus a display snapshot, so
 * they stay readable and unchanged (SPEC 5.2, AC8).
 * Integrity: one row per (organization, method key); the same contracts-driven checks
 * as the definitions table, so an org copy can never drift outside the catalogue's
 * value lists. The legacy_method projection is configuration, not a guess: null means
 * the method has no legacy cash/bank equivalent and enum-typed consumers must refuse
 * it (plan amendment on #670).
 * Not expressible here: that the settlement account a payment picks is an eligible,
 * active, postable account of the right kind (the F1 payment-account boundary and
 * the payment-method resolver, in the service).
 */
export const organizationPaymentMethods = pgTable(
  "organization_payment_methods",
  {
    id: pk(),
    orgId: orgRef(),
    methodKey: text("method_key").notNull(),
    countryCode: text("country_code"),
    family: text("family").notNull(),
    direction: text("direction").notNull(),
    channels: text("channels").array().notNull(),
    labelEn: text("label_en").notNull(),
    labelAr: text("label_ar").notNull(),
    referenceRequired: boolean("reference_required").notNull().default(false),
    confirmationPolicy: text("confirmation_policy").notNull().default("manual"),
    eligibleAccountKinds: text("eligible_account_kinds").array().notNull(),
    legacyMethod: text("legacy_method"),
    providerKey: text("provider_key"),
    enabled: boolean("enabled").notNull().default(true),
    isCustom: boolean("is_custom").notNull().default(false),
    ...timestamps(),
  },
  (t) => [
    uniqueIndex("ux_organization_payment_method_org_key").on(t.orgId, t.methodKey),
    index("ix_organization_payment_method_org").on(t.orgId),
    check(
      "ck_organization_payment_method_key_fmt",
      matchesRegex(t.methodKey, PAYMENT_METHOD_KEY_REGEX.source)
    ),
    check(
      "ck_organization_payment_method_text_len",
      sql`${lengthBetween(t.methodKey, 1, PAYMENT_METHOD_KEY_MAX_LENGTH)} and ${lengthBetween(t.labelEn, 1, PAYMENT_METHOD_LABEL_MAX_LENGTH)} and ${lengthBetween(t.labelAr, 1, PAYMENT_METHOD_LABEL_MAX_LENGTH)} and (${t.providerKey} is null or ${lengthBetween(t.providerKey, 1, PAYMENT_METHOD_PROVIDER_KEY_MAX_LENGTH)})`
    ),
    check(
      "ck_organization_payment_method_country_code",
      sql`${t.countryCode} is null or ${matchesRegex(t.countryCode, PAYMENT_METHOD_COUNTRY_CODE_REGEX.source)}`
    ),
    check(
      "ck_organization_payment_method_family",
      sql`${t.family} in (${inList(PAYMENT_METHOD_FAMILIES)})`
    ),
    check(
      "ck_organization_payment_method_direction",
      sql`${t.direction} in (${inList(PAYMENT_METHOD_DIRECTIONS)})`
    ),
    check(
      "ck_organization_payment_method_confirmation_policy",
      sql`${t.confirmationPolicy} in (${inList(PAYMENT_METHOD_CONFIRMATION_POLICIES)})`
    ),
    check(
      "ck_organization_payment_method_legacy_method",
      sql`${t.legacyMethod} is null or ${t.legacyMethod} in (${inList(PAYMENT_METHOD_LEGACY_METHODS)})`
    ),
    check(
      "ck_organization_payment_method_channels",
      sql`${t.channels} <@ ${arrayOf(PAYMENT_METHOD_CHANNELS)} and cardinality(${t.channels}) >= 1`
    ),
    check(
      "ck_organization_payment_method_eligible_kinds",
      sql`${t.eligibleAccountKinds} <@ ${arrayOf(PAYMENT_ACCOUNT_KINDS)} and cardinality(${t.eligibleAccountKinds}) >= 1`
    ),
  ]
)
export type OrganizationPaymentMethod = typeof organizationPaymentMethods.$inferSelect
export type NewOrganizationPaymentMethod = typeof organizationPaymentMethods.$inferInsert
