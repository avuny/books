import { sql } from "drizzle-orm"
import { boolean, check, pgTable, text, unique } from "drizzle-orm/pg-core"
import { pk, timestamps } from "../_helpers.js"

/**
 * APP TYPES (#1772). The category above a business application: ERP, GYM, Dental.
 *
 * Rows, not an enum: an admin can add a type, and the platform admin screen names it in
 * both languages. A code is the stable identity and is never reused; renaming a type
 * changes `name_en` and `name_ar`, never `code`.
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
    code: text("code").notNull(),
    nameEn: text("name_en").notNull(),
    nameAr: text("name_ar").notNull(),
    /**
     * Inactive hides a type from the picker without deleting it. Rows are never deleted:
     * applications and organisations reference them.
     */
    isActive: boolean("is_active").notNull().default(true),
    ...timestamps(),
  },
  (t) => [
    unique("ux_app_types_code").on(t.code),
    check("ck_app_types_code_format", sql`${t.code} ~ '^[a-z][a-z0-9-]*$'`),
  ]
)
export type AppType = typeof appTypes.$inferSelect
