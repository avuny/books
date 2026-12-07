/**
 * Seeds the payment method catalogue (payment_method_definitions) from the country
 * pack definitions in @avuny/contracts (PAYMENT_METHOD_PACKS, Treasury SPEC 2.6/10).
 *
 *   pnpm seed:payment-methods      # upsert every pack definition
 *   tsx seed/payment-methods.seed.ts
 *
 * Properties:
 *   - Idempotent: rows are upserted on (country_code, method_key) — or on method_key
 *     alone for the generic pack (country_code IS NULL) — so re-running refreshes the
 *     catalogue and never duplicates. Removing a definition from contracts never
 *     deletes a row here; retire it with is_active instead.
 *   - Definitions live in contracts; this script only syncs them.
 */
import { join } from "node:path"
import { sql } from "drizzle-orm"
import dotenv from "dotenv"
import { PAYMENT_METHOD_PACKS } from "@avuny/contracts/payment-method"
import {
  createDbClient,
  paymentMethodDefinitions,
  type Database,
  type NewPaymentMethodDefinition,
} from "../src/index.js"

/** Pure: flatten the packs into definition rows. */
export function buildPaymentMethodDefinitionRows(): NewPaymentMethodDefinition[] {
  return PAYMENT_METHOD_PACKS.flatMap((pack) =>
    pack.methods.map((entry) => ({
      methodKey: entry.methodKey,
      countryCode: pack.countryCode,
      family: entry.family,
      direction: entry.direction,
      channels: [...entry.channels],
      labelEn: entry.labelEn,
      labelAr: entry.labelAr,
      referenceRequired: entry.referenceRequired,
      confirmationPolicy: entry.confirmationPolicy,
      eligibleAccountKinds: [...entry.eligibleAccountKinds],
      legacyMethod: entry.legacyMethod,
      providerKey: entry.providerKey,
    })),
  )
}

const refresh = {
  family: sql`excluded.family`,
  direction: sql`excluded.direction`,
  channels: sql`excluded.channels`,
  labelEn: sql`excluded.label_en`,
  labelAr: sql`excluded.label_ar`,
  referenceRequired: sql`excluded.reference_required`,
  confirmationPolicy: sql`excluded.confirmation_policy`,
  eligibleAccountKinds: sql`excluded.eligible_account_kinds`,
  legacyMethod: sql`excluded.legacy_method`,
  providerKey: sql`excluded.provider_key`,
  isActive: sql`true`,
  updatedAt: sql`now()`,
}

export async function seedPaymentMethodDefinitions(db: Database): Promise<number> {
  const rows = buildPaymentMethodDefinitionRows()
  const generic = rows.filter((r) => r.countryCode === null || r.countryCode === undefined)
  const country = rows.filter((r) => r.countryCode !== null && r.countryCode !== undefined)
  if (generic.length > 0) {
    await db
      .insert(paymentMethodDefinitions)
      .values(generic)
      .onConflictDoUpdate({
        target: [paymentMethodDefinitions.methodKey],
        targetWhere: sql`${paymentMethodDefinitions.countryCode} is null`,
        set: refresh,
      })
  }
  if (country.length > 0) {
    await db
      .insert(paymentMethodDefinitions)
      .values(country)
      .onConflictDoUpdate({
        target: [paymentMethodDefinitions.countryCode, paymentMethodDefinitions.methodKey],
        targetWhere: sql`${paymentMethodDefinitions.countryCode} is not null`,
        set: refresh,
      })
  }
  return rows.length
}

const isMain = import.meta.url === `file://${process.argv[1]}`
if (isMain) {
  dotenv.config()
  if (!process.env.DATABASE_URL) {
    dotenv.config({ path: join(import.meta.dirname, "../.env") })
  }
  const databaseUrl = process.env.DATABASE_URL
  if (!databaseUrl) {
    throw new Error("DATABASE_URL environment variable is required to run the payment-methods seed.")
  }
  const db = createDbClient(databaseUrl)
  const count = await seedPaymentMethodDefinitions(db)
  console.log(`payment-methods seed: ${count} definitions upserted`)
  process.exit(0)
}
