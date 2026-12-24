import { sql } from "drizzle-orm"
import { boolean, check, jsonb, pgTable, text, unique } from "drizzle-orm/pg-core"
import { pk, timestamps } from "../_helpers.js"

/**
 * APP TYPES (#1772). The category above a business application: ERP, GYM, Dental.
 *
 * Rows, not an enum: an admin can add a type, and the platform admin screen names it in
 * both languages. A key is the stable identity and is never reused; renaming a type
 * changes `name_en` and `name_ar`, never `key`.
 *
 * The type grants nothing. It constrains which business application an organisation may
 * be given - an admin-choice constraint, not a runtime one. Entitlements still come from
 * the plan, and navigation still comes from the application's modes.
 *
 * A type with no applications is a valid state, not an error: a market can exist before
 * its product does.
 */
export const appTypes = pgTable(
  "app_types",
  {
    id: pk(),
    key: text("key").notNull(),
    nameEn: text("name_en").notNull(),
    nameAr: text("name_ar").notNull(),
    // Translation map (#2073 catalog sub-slice, dual-write): non-English locales
    // only, never `en`. `name_en` stays the canonical English base and `name_ar`
    // stays written alongside the map until the drop/rename slice.
    nameTranslations: jsonb("name_translations")
      .$type<Record<string, string>>()
      .notNull()
      .default({}),
    /**
     * Inactive hides a type from the picker without deleting it. Rows are never deleted:
     * applications and organisations reference them.
     */
    isActive: boolean("is_active").notNull().default(true),
    ...timestamps(),
  },
  (t) => [
    unique("ux_app_types_key").on(t.key),
    check("ck_app_types_key_format", sql`${t.key} ~ '^[a-z][a-z0-9-]*$'`),
  ]
)
export type AppType = typeof appTypes.$inferSelect
