import { pgTable, text, timestamp } from "drizzle-orm/pg-core"

/**
 * Platform-edited display overrides for tenant registry modules (A3-02 follow-up,
 * PLATFORM-ADMIN-SPEC 6). The registry in code remains the source of truth; a row here only
 * changes how a module is presented, never which actions exist or who may hold them.
 *
 * `module` is a plain text registry key, typed from @avuny/contracts on purpose: adding, renaming
 * or removing a module is a registry edit, not a migration. A row whose key the registry no longer
 * has is ignored when the view is built and listed as stale in the editor. The seed never touches
 * this table.
 */
export const moduleOverrides = pgTable("module_overrides", {
  id: text("id")
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID()),

  module: text("module").notNull().unique(),

  nameEn: text("nameEn"),
  nameAr: text("nameAr"),

  descriptionEn: text("descriptionEn"),
  descriptionAr: text("descriptionAr"),

  updatedBy: text("updatedBy"),

  createdAt: timestamp("createdAt", { precision: 3 }).notNull().defaultNow(),
  updatedAt: timestamp("updatedAt", { precision: 3 })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
})

export type ModuleOverrideRow = typeof moduleOverrides.$inferSelect
export type NewModuleOverrideRow = typeof moduleOverrides.$inferInsert
