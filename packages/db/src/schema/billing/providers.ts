import { sql } from "drizzle-orm"
import { boolean, check, index, integer, jsonb, pgTable, text, uniqueIndex, uuid } from "drizzle-orm/pg-core"
import { platformAdmins } from "../platform/admins.js"
import { planPrices } from "./plans.js"
import { lengthBetween, matchesRegex, pk, timestamps, timestamptz } from "../_helpers.js"

/**
 * PAYMENT_PROVIDERS: gateway registry (saas-architecture SPEC, decision Q25). Gateways are data:
 * which exist, whether enabled per environment, for which countries and currencies, in what order.
 * `secretRef` names a secret held by the platform Worker. The secret itself is never stored here.
 * Written only by the platform API.
 */
export const paymentProviders = pgTable(
  "payment_providers",
  {
    id: pk(),
    code: text("code").notNull(),
    name: text("name").notNull(),
    environment: text("environment").notNull().default("test"),
    isEnabled: boolean("is_enabled").notNull().default(false),
    sort: integer("sort").notNull().default(0),
    countries: text("countries").array().notNull().default(sql`'{}'::text[]`),
    currencies: text("currencies").array().notNull().default(sql`'{}'::text[]`),
    secretRef: text("secret_ref"),
    config: jsonb("config").$type<Record<string, unknown>>().notNull().default({}),
    updatedBy: uuid("updated_by").references(() => platformAdmins.id, { onDelete: "set null" }),
    ...timestamps(),
  },
  (t) => [
    uniqueIndex("payment_providers_code_env_uidx").on(t.code, t.environment),
    index("payment_providers_sort_idx").on(t.sort),
    check("payment_providers_code_chk", matchesRegex(t.code, "^[a-z][a-z0-9_]{1,31}$")),
    check("payment_providers_name_chk", lengthBetween(t.name, 1, 80)),
    check("payment_providers_env_chk", sql`${t.environment} in ('test', 'live')`),
    check(
      "payment_providers_secret_ref_chk",
      sql`${t.secretRef} is null or (${matchesRegex(t.secretRef, "^[A-Z][A-Z0-9_]{2,63}$")} and ${t.secretRef} not like 'PLATFORM\\_%' and ${t.secretRef} not in ('DATABASE_URL', 'RESEND_API_KEY', 'EMAIL_FROM', 'BILLING_MODE', 'CLOUDFLARE_API_TOKEN', 'ACCESS_TOKEN_SECRET', 'REFRESH_TOKEN_SECRET'))`
    ),
  ]
)

/**
 * PLAN_PRICE_PROVIDER_REFS: the gateway-side price id for a plan price, one per gateway.
 * Replaces the single `plan_prices.provider_price_ref` (kept until the data is moved).
 */
export const planPriceProviderRefs = pgTable(
  "plan_price_provider_refs",
  {
    id: pk(),
    planPriceId: uuid("plan_price_id")
      .notNull()
      .references(() => planPrices.id, { onDelete: "cascade" }),
    provider: text("provider").notNull(),
    ref: text("ref").notNull(),
    ...timestamps(),
  },
  (t) => [
    uniqueIndex("plan_price_provider_refs_uidx").on(t.planPriceId, t.provider),
    check("plan_price_provider_refs_ref_chk", lengthBetween(t.ref, 1, 200)),
  ]
)

/**
 * PROVIDER_EVENTS: the event ledger (SPEC R18, AC8). Every gateway event is written here before
 * any handler logic, unique per `(provider, event_id)`, so a replayed or duplicated delivery is
 * recognised. `processedAt` is set once the event has been applied (or deliberately skipped as
 * stale); `outcome` says which. The payload is kept for replay and is redacted when shown (PA-R11).
 */
export const providerEvents = pgTable(
  "provider_events",
  {
    id: pk(),
    provider: text("provider").notNull(),
    eventId: text("event_id").notNull(),
    type: text("type").notNull(),
    receivedAt: timestamptz("received_at").notNull().defaultNow(),
    processedAt: timestamptz("processed_at"),
    outcome: text("outcome").$type<"applied" | "stale" | "unmatched" | "ignored" | "failed">(),
    error: text("error"),
    payload: jsonb("payload").$type<Record<string, unknown>>().notNull().default({}),
  },
  (t) => [
    uniqueIndex("provider_events_provider_event_uidx").on(t.provider, t.eventId),
    index("provider_events_received_idx").on(t.receivedAt),
    check(
      "provider_events_outcome_chk",
      sql`${t.outcome} is null or ${t.outcome} in ('applied', 'stale', 'unmatched', 'ignored', 'failed')`
    ),
  ]
)
