import { sql } from "drizzle-orm"
import {
  boolean,
  foreignKey,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  unique,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core"
import {
  MAPPING_TEMPLATE_KINDS,
  MAPPING_TEMPLATE_VISIBILITIES,
} from "@avuny/contracts/data-exchange"
import { createdAt, pk, timestamps } from "../_helpers.js"
import { orgRef } from "../organization/organizations.js"
import { users } from "../user/users.js"

export const mappingTemplateKindEnum = pgEnum("mapping_template_kind", MAPPING_TEMPLATE_KINDS)
export const mappingTemplateVisibilityEnum = pgEnum(
  "mapping_template_visibility",
  MAPPING_TEMPLATE_VISIBILITIES
)

/**
 * MAPPING_TEMPLATES: saved import and export mappings. PRIVATE templates are unique per
 * owner, ORG templates per organization (two partial unique indexes). Every save adds an
 * immutable row to mapping_template_versions; jobs reference (template_id, version).
 */
export const mappingTemplates = pgTable(
  "mapping_templates",
  {
    id: pk(),
    orgId: orgRef(),
    kind: mappingTemplateKindEnum("kind").notNull(),
    entity: text("entity").notNull(),
    name: text("name").notNull(),
    sourceSystem: text("source_system"),
    profileKey: text("profile_key"),
    profileVersion: text("profile_version"),
    definition: jsonb("definition").$type<Record<string, unknown>>().notNull(),
    headerFingerprint: text("header_fingerprint"),
    visibility: mappingTemplateVisibilityEnum("visibility").notNull().default("PRIVATE"),
    ownerId: uuid("owner_id")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    version: integer("version").notNull().default(1),
    archived: boolean("archived").notNull().default(false),
    ...timestamps(),
  },
  (t) => [
    unique("ux_mapping_template_org_id").on(t.orgId, t.id),
    uniqueIndex("ux_mapping_template_private_name")
      .on(t.orgId, t.ownerId, sql`lower(${t.name})`, t.kind, t.entity)
      .where(sql`${t.visibility} = 'PRIVATE'`),
    uniqueIndex("ux_mapping_template_org_name")
      .on(t.orgId, sql`lower(${t.name})`, t.kind, t.entity)
      .where(sql`${t.visibility} = 'ORG'`),
    index("ix_mapping_template_lookup").on(t.orgId, t.kind, t.entity, t.headerFingerprint),
  ]
)

export const mappingTemplateVersions = pgTable(
  "mapping_template_versions",
  {
    orgId: orgRef("cascade"),
    templateId: uuid("template_id").notNull(),
    version: integer("version").notNull(),
    definition: jsonb("definition").$type<Record<string, unknown>>().notNull(),
    createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: createdAt(),
  },
  (t) => [
    primaryKey({ name: "pk_mapping_template_version", columns: [t.templateId, t.version] }),
    foreignKey({
      name: "fk_mapping_template_version_template",
      columns: [t.orgId, t.templateId],
      foreignColumns: [mappingTemplates.orgId, mappingTemplates.id],
    }).onDelete("cascade"),
  ]
)

export type MappingTemplate = typeof mappingTemplates.$inferSelect
export type NewMappingTemplate = typeof mappingTemplates.$inferInsert
