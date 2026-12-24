import { relations } from "drizzle-orm";
import {
  boolean,
  integer,
  jsonb,
  unique,
  pgTable,
  text,
  timestamp,
} from "drizzle-orm/pg-core";
import type { SidebarHeadingType, SidebarOptionName } from "@avuny/contracts";

// `name` is plain text typed from the module registry (@avuny/contracts,
// modules/registry.ts) on purpose: adding, renaming or removing a sidebar option or
// heading is a registry edit plus a seed run, never a migration.

// Sidebar headings

export const sidebarHeadings = pgTable("sidebar_headings", {
  id: text("id")
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID()),

  name: text("name").$type<SidebarHeadingType>().notNull().unique(),

  icon: text("icon").notNull(),

  isActive: boolean("isActive").notNull().default(true),

  createdAt: timestamp("createdAt", { precision: 3 })
    .notNull()
    .defaultNow(),

  updatedAt: timestamp("updatedAt", { precision: 3 })
    .notNull()
    .$onUpdate(() => new Date()),
});

// Sidebar options

export const sidebarOptions = pgTable("sidebar_options", {
  id: text("id")
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID()),

  name: text("name").$type<SidebarOptionName>().notNull().unique(),

  icon: text("icon"),

  path: text("path").notNull(),

  sidebarHeadingId: text("sidebarHeadingId")
    .notNull()
    .references(() => sidebarHeadings.id, {
      onDelete: "cascade",
    }),

  isActive: boolean("isActive").notNull().default(true),

  createdAt: timestamp("createdAt", { precision: 3 })
    .notNull()
    .defaultNow(),

  updatedAt: timestamp("updatedAt", { precision: 3 })
    .notNull()
    .$onUpdate(() => new Date()),
});

// Relations

export const sidebarHeadingsRelations = relations(
  sidebarHeadings,
  ({ many }) => ({
    sidebarOptions: many(sidebarOptions),
  }),
);

export const sidebarOptionsRelations = relations(
  sidebarOptions,
  ({ one }) => ({
    sidebarHeading: one(sidebarHeadings, {
      fields: [sidebarOptions.sidebarHeadingId],
      references: [sidebarHeadings.id],
    }),
  }),
);

// Inferred types

export type SidebarHeading = typeof sidebarHeadings.$inferSelect;
export type NewSidebarHeading = typeof sidebarHeadings.$inferInsert;

export type SidebarOption = typeof sidebarOptions.$inferSelect;
export type NewSidebarOption = typeof sidebarOptions.$inferInsert;

// Sidebar overrides (A3-02). Presentation only: label, icon, order, hidden. Written by the
// platform admin app, read by the tenant sidebar service. `name` is a registry key; a row whose
// key the registry no longer has is ignored at read time and listed as stale in the admin app.
// The seed never touches this table.

export const sidebarOverrides = pgTable(
  "sidebar_overrides",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    kind: text("kind").$type<"heading" | "option">().notNull(),
    name: text("name").notNull(),
    labelEn: text("labelEn"),
    labelAr: text("labelAr"),
    // Translation map (#2073 overrides sub-slice, dual-write): non-English locales
    // only, never `en`; absent key inherits the registry label for that locale.
    labelTranslations: jsonb("label_translations")
      .$type<Record<string, string>>()
      .notNull()
      .default({}),
    icon: text("icon"),
    sortOrder: integer("sortOrder"),
    hidden: boolean("hidden"),
    // Options only: show under this other heading (A3-02).
    groupName: text("groupName"),
    updatedBy: text("updatedBy"),
    createdAt: timestamp("createdAt", { precision: 3 }).notNull().defaultNow(),
    updatedAt: timestamp("updatedAt", { precision: 3 })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (t) => [unique("sidebar_overrides_kind_name_unique").on(t.kind, t.name)],
);
