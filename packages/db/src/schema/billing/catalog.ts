import { sql } from "drizzle-orm"
import {
  boolean,
  check,
  integer,
  jsonb,
  pgTable,
  text,
  uniqueIndex,
} from "drizzle-orm/pg-core"
import { pk, timestamps } from "../_helpers.js"

/**
 * CATALOG tables (PLATFORM-ADMIN-SPEC 4.1, PAC7). The set of entitlement keys is defined in code and
 * synced into these tables by the seed, which owns the structural columns (`key`, `enforced_by`,
 * `is_active`, value shape). The admin app owns the display columns (label, description, icon,
 * order, visibility). The seed inserts display defaults once and never overwrites them. A key code
 * no longer defines is kept with `is_active = false`, so plans that still mention it stay readable
 * and the admin app can warn.
 */

/** CATALOG_MODULES: one row per product module (`module.<key>`). */
export const catalogModules = pgTable(
  "catalog_modules",
  {
    id: pk(),
    key: text("key").notNull(),
    // Product module this row describes, without the `module.` prefix.
    moduleKey: text("module_key").notNull(),
    // Display columns (admin-owned after the first insert).
    label: text("label").notNull(),
    description: text("description").notNull().default(""),
    icon: text("icon"),
    sort: integer("sort").notNull().default(0),
    showLocked: boolean("show_locked").notNull().default(false),
    defaultOn: boolean("default_on").notNull().default(false),
    showOnPricing: boolean("show_on_pricing").notNull().default(true),
    // Structural columns (seed-owned).
    enforcedBy: text("enforced_by"),
    isActive: boolean("is_active").notNull().default(true),
    ...timestamps(),
  },
  (t) => [
    uniqueIndex("catalog_modules_key_uidx").on(t.key),
    check(
      "catalog_modules_key_chk",
      sql`${t.key} = 'module.' || ${t.moduleKey}`
    ),
  ]
)

/** CATALOG_FEATURES: one row per `feature.<name>`. */
export const catalogFeatures = pgTable(
  "catalog_features",
  {
    id: pk(),
    key: text("key").notNull(),
    label: text("label").notNull(),
    description: text("description").notNull().default(""),
    icon: text("icon"),
    sort: integer("sort").notNull().default(0),
    showOnPricing: boolean("show_on_pricing").notNull().default(true),
    // Seed-owned: `boolean`, or `enum` with `enum_values` (ordered, lowest first).
    valueType: text("value_type").notNull().default("boolean"),
    enumValues: jsonb("enum_values").$type<string[]>().notNull().default([]),
    defaultValue: jsonb("default_value")
      .$type<boolean | string>()
      .notNull()
      .default(false),
    enforcedBy: text("enforced_by"),
    isActive: boolean("is_active").notNull().default(true),
    ...timestamps(),
  },
  (t) => [
    uniqueIndex("catalog_features_key_uidx").on(t.key),
    check("catalog_features_key_chk", sql`${t.key} like 'feature.%'`),
    check(
      "catalog_features_type_chk",
      sql`${t.valueType} in ('boolean', 'enum')`
    ),
  ]
)

/** CATALOG_LIMITS: one row per `limit.<name>`. -1 means unlimited (SPEC 2.1). */
export const catalogLimits = pgTable(
  "catalog_limits",
  {
    id: pk(),
    key: text("key").notNull(),
    label: text("label").notNull(),
    description: text("description").notNull().default(""),
    icon: text("icon"),
    sort: integer("sort").notNull().default(0),
    showOnPricing: boolean("show_on_pricing").notNull().default(true),
    // Seed-owned. `scope` names what is counted (for example `org`, `warehouse`, `member`).
    unit: text("unit").notNull().default("count"),
    scope: text("scope"),
    defaultValue: integer("default_value").notNull().default(0),
    enforcedBy: text("enforced_by"),
    isActive: boolean("is_active").notNull().default(true),
    ...timestamps(),
  },
  (t) => [
    uniqueIndex("catalog_limits_key_uidx").on(t.key),
    check("catalog_limits_key_chk", sql`${t.key} like 'limit.%'`),
    check("catalog_limits_default_chk", sql`${t.defaultValue} >= -1`),
  ]
)

export type CatalogModule = typeof catalogModules.$inferSelect
export type CatalogFeature = typeof catalogFeatures.$inferSelect
export type CatalogLimit = typeof catalogLimits.$inferSelect
