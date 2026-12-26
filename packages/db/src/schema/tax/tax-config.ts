import { sql } from "drizzle-orm"
import { boolean, check, date, foreignKey, index, integer, jsonb, pgTable, text, unique, uniqueIndex, uuid, bigint } from "drizzle-orm/pg-core"
import {
    TAX_BEHAVIORS,
    TAX_CLASS_KINDS,
    TAX_CODE_MAX_LENGTH,
    TAX_CODE_STATUSES,
    TAX_COMPONENT_BASES,
    TAX_DIRECTIONS,
    TAX_DOCUMENT_TYPES,
    TAX_GROUP_MAX_MEMBERS,
    TAX_NAME_MAX_LENGTH,
    TAX_REFERENCE_MAX_LENGTH,
    TAX_REGION_MAX_LENGTH,
    TAX_REGISTRATION_NUMBER_MAX_LENGTH,
    TAX_ROUNDING_MODES,
} from "@avuny/contracts/tax"
import { lengthBetween, pk, timestamps, timestamptz } from "../_helpers.js"
import { orgRef } from "../organization/organizations.js"
import { parties } from "../party/parties.js"
import { taxCodes, taxRates } from "./tax-codes.js"

const list = (values: readonly string[]) => sql.raw(values.map((v) => `'${v}'`).join(", "))

/**
 * TAX_GROUPS: a code that expands to several components applied in order (for example VAT plus table tax).
 * Flow: created DRAFT, ACTIVE or INACTIVE like a code. Members are replaced as a set by the service.
 * Integrity: ux_tax_group_org_id (org_id, id) is the FK target for members and rules,
 * ux_tax_group_org_code (org_id, lower(code)) is unique per organization. A group code and a tax code may
 * share a string, the rule result says which one it points at.
 * Not expressible here: that a group has at least one member and mixes no ADDED with INCLUDED members (service).
 */
export const taxGroups = pgTable(
    "tax_groups",
    {
        id: pk(),
        orgId: orgRef(),
        code: text("code").notNull(),
        nameEn: text("name_en").notNull(),
        nameAr: text("name_ar").notNull(),
        // Scalable translations map (#2075). Holds non-base locales only; `name_en`
        // stays the canonical base until the rename step. `name_ar` is the legacy
        // column and is still written and read until the drop slice.
        nameTranslations: jsonb("name_translations")
            .$type<Record<string, string>>()
            .notNull()
            .default({}),
        status: text("status").notNull().default("DRAFT"),
        ...timestamps(),
    },
    (t) => [
        unique("ux_tax_group_org_id").on(t.orgId, t.id),
        uniqueIndex("ux_tax_group_org_code").on(t.orgId, sql`lower(${t.code})`),
        // Read path for a display name in a locale (#2075): the Arabic name if the
        // map has one, otherwise the base name. Mirrors the HR pilot's index.
        index("ix_tax_group_org_name_ar").on(
            t.orgId,
            sql`lower(coalesce(${t.nameTranslations}->>'ar', ${t.nameEn}))`
        ),
        check("ck_tax_group_code_len", lengthBetween(t.code, 1, TAX_CODE_MAX_LENGTH)),
        check("ck_tax_group_name_en_len", lengthBetween(t.nameEn, 1, TAX_NAME_MAX_LENGTH)),
        check("ck_tax_group_name_ar_len", lengthBetween(t.nameAr, 1, TAX_NAME_MAX_LENGTH)),
        check("ck_tax_group_status", sql`${t.status} IN (${list(TAX_CODE_STATUSES)})`),
    ]
)
export type TaxGroup = typeof taxGroups.$inferSelect
export type NewTaxGroup = typeof taxGroups.$inferInsert

/**
 * TAX_GROUP_MEMBERS: ordered components of a group.
 * Integrity: composite FKs to tax_groups (cascade, the members belong to the group) and tax_codes (restrict),
 * ux_tax_group_member_position (org_id, group_id, position) and ux_tax_group_member_code (org_id, group_id,
 * tax_code_id), position 0-based and below the component limit, base is NET or NET_PLUS_PREVIOUS.
 */
export const taxGroupMembers = pgTable(
    "tax_group_members",
    {
        id: pk(),
        orgId: orgRef(),
        groupId: uuid("group_id").notNull(),
        taxCodeId: uuid("tax_code_id").notNull(),
        position: integer("position").notNull(),
        base: text("base").notNull().default("NET"),
        ...timestamps(),
    },
    (t) => [
        unique("ux_tax_group_member_position").on(t.orgId, t.groupId, t.position),
        unique("ux_tax_group_member_code").on(t.orgId, t.groupId, t.taxCodeId),
        index("ix_tax_group_member_code").on(t.orgId, t.taxCodeId),
        foreignKey({ name: "fk_tax_group_member_group", columns: [t.orgId, t.groupId], foreignColumns: [taxGroups.orgId, taxGroups.id] }).onDelete("cascade"),
        foreignKey({ name: "fk_tax_group_member_code", columns: [t.orgId, t.taxCodeId], foreignColumns: [taxCodes.orgId, taxCodes.id] }).onDelete("restrict"),
        check("ck_tax_group_member_position", sql`${t.position} BETWEEN 0 AND ${sql.raw(String(TAX_GROUP_MAX_MEMBERS - 1))}`),
        check("ck_tax_group_member_base", sql`${t.base} IN (${list(TAX_COMPONENT_BASES)})`),
    ]
)
export type TaxGroupMember = typeof taxGroupMembers.$inferSelect
export type NewTaxGroupMember = typeof taxGroupMembers.$inferInsert

/**
 * TAX_CLASSES: item and party classes that tax rules match on.
 * Integrity: ux_tax_class_org_id (org_id, id) is the FK target, ux_tax_class_org_kind_code
 * (org_id, kind, lower(code)) is unique, kind is ITEM or PARTY.
 */
export const taxClasses = pgTable(
    "tax_classes",
    {
        id: pk(),
        orgId: orgRef(),
        kind: text("kind").notNull(),
        code: text("code").notNull(),
        nameEn: text("name_en").notNull(),
        nameAr: text("name_ar").notNull(),
        // Scalable translations map (#2075). See tax_groups above.
        nameTranslations: jsonb("name_translations")
            .$type<Record<string, string>>()
            .notNull()
            .default({}),
        isActive: boolean("is_active").notNull().default(true),
        ...timestamps(),
    },
    (t) => [
        unique("ux_tax_class_org_id").on(t.orgId, t.id),
        uniqueIndex("ux_tax_class_org_kind_code").on(t.orgId, t.kind, sql`lower(${t.code})`),
        index("ix_tax_class_org_name_ar").on(
            t.orgId,
            sql`lower(coalesce(${t.nameTranslations}->>'ar', ${t.nameEn}))`
        ),
        check("ck_tax_class_kind", sql`${t.kind} IN (${list(TAX_CLASS_KINDS)})`),
        check("ck_tax_class_code_len", lengthBetween(t.code, 1, TAX_CODE_MAX_LENGTH)),
        check("ck_tax_class_name_en_len", lengthBetween(t.nameEn, 1, TAX_NAME_MAX_LENGTH)),
        check("ck_tax_class_name_ar_len", lengthBetween(t.nameAr, 1, TAX_NAME_MAX_LENGTH)),
    ]
)
export type TaxClass = typeof taxClasses.$inferSelect
export type NewTaxClass = typeof taxClasses.$inferInsert

/**
 * TAX_RULES: data-driven mapping from line conditions to a tax code or group, evaluated by ascending
 * priority, first match wins. A null condition matches anything.
 * Integrity: exactly one of result_tax_code_id and result_tax_group_id is set (ck_tax_rule_result),
 * composite FKs to the classes, code and group (restrict), effective_to is after effective_from,
 * ux_tax_rule_org_priority (org_id, priority) keeps the order unambiguous.
 * Not expressible here: that item_class_id points at an ITEM class and party_class_id at a PARTY class (service).
 */
export const taxRules = pgTable(
    "tax_rules",
    {
        id: pk(),
        orgId: orgRef(),
        priority: integer("priority").notNull(),
        effectiveFrom: date("effective_from", { mode: "string" }).notNull(),
        effectiveTo: date("effective_to", { mode: "string" }),
        direction: text("direction"),
        documentType: text("document_type"),
        region: text("region"),
        itemClassId: uuid("item_class_id"),
        partyClassId: uuid("party_class_id"),
        resultTaxCodeId: uuid("result_tax_code_id"),
        resultTaxGroupId: uuid("result_tax_group_id"),
        isActive: boolean("is_active").notNull().default(true),
        ...timestamps(),
    },
    (t) => [
        unique("ux_tax_rule_org_id").on(t.orgId, t.id),
        unique("ux_tax_rule_org_priority").on(t.orgId, t.priority),
        foreignKey({ name: "fk_tax_rule_item_class", columns: [t.orgId, t.itemClassId], foreignColumns: [taxClasses.orgId, taxClasses.id] }).onDelete("restrict"),
        foreignKey({ name: "fk_tax_rule_party_class", columns: [t.orgId, t.partyClassId], foreignColumns: [taxClasses.orgId, taxClasses.id] }).onDelete("restrict"),
        foreignKey({ name: "fk_tax_rule_code", columns: [t.orgId, t.resultTaxCodeId], foreignColumns: [taxCodes.orgId, taxCodes.id] }).onDelete("restrict"),
        foreignKey({ name: "fk_tax_rule_group", columns: [t.orgId, t.resultTaxGroupId], foreignColumns: [taxGroups.orgId, taxGroups.id] }).onDelete("restrict"),
        check("ck_tax_rule_priority", sql`${t.priority} >= 0`),
        check("ck_tax_rule_range", sql`${t.effectiveTo} IS NULL OR ${t.effectiveTo} > ${t.effectiveFrom}`),
        check("ck_tax_rule_direction", sql`${t.direction} IS NULL OR ${t.direction} IN (${list(TAX_DIRECTIONS)})`),
        check("ck_tax_rule_document_type", sql`${t.documentType} IS NULL OR ${t.documentType} IN (${list(TAX_DOCUMENT_TYPES)})`),
        check("ck_tax_rule_region_len", sql`${t.region} IS NULL OR char_length(${t.region}) BETWEEN 1 AND ${sql.raw(String(TAX_REGION_MAX_LENGTH))}`),
        check(
            "ck_tax_rule_result",
            sql`(${t.resultTaxCodeId} IS NOT NULL AND ${t.resultTaxGroupId} IS NULL) OR (${t.resultTaxCodeId} IS NULL AND ${t.resultTaxGroupId} IS NOT NULL)`
        ),
    ]
)
export type TaxRule = typeof taxRules.$inferSelect
export type NewTaxRule = typeof taxRules.$inferInsert

/**
 * TAX_PARTY_PROFILES: tax registration data of a party (customer or vendor), one row per party.
 * Integrity: composite FK (org_id, party_id) -> parties (org_id, id) restrict, unique per party,
 * optional composite FK to a PARTY tax class, certificate validity is ordered.
 * Business data: shown only to roles with read:tax_party_profile, never logged beyond the last four characters.
 */
export const taxPartyProfiles = pgTable(
    "tax_party_profiles",
    {
        id: pk(),
        orgId: orgRef(),
        partyId: uuid("party_id").notNull(),
        registrationNumber: text("registration_number"),
        taxOffice: text("tax_office"),
        partyClassId: uuid("party_class_id"),
        withholdingApplies: boolean("withholding_applies").notNull().default(false),
        exemptionReference: text("exemption_reference"),
        exemptionValidFrom: date("exemption_valid_from", { mode: "string" }),
        exemptionValidTo: date("exemption_valid_to", { mode: "string" }),
        ...timestamps(),
    },
    (t) => [
        unique("ux_tax_party_profile_org_id").on(t.orgId, t.id),
        unique("ux_tax_party_profile_party").on(t.orgId, t.partyId),
        foreignKey({ name: "fk_tax_party_profile_party", columns: [t.orgId, t.partyId], foreignColumns: [parties.orgId, parties.id] }).onDelete("restrict"),
        foreignKey({ name: "fk_tax_party_profile_class", columns: [t.orgId, t.partyClassId], foreignColumns: [taxClasses.orgId, taxClasses.id] }).onDelete("restrict"),
        check("ck_tax_party_profile_reg_len", sql`${t.registrationNumber} IS NULL OR char_length(${t.registrationNumber}) BETWEEN 1 AND ${sql.raw(String(TAX_REGISTRATION_NUMBER_MAX_LENGTH))}`),
        check("ck_tax_party_profile_office_len", sql`${t.taxOffice} IS NULL OR char_length(${t.taxOffice}) BETWEEN 1 AND ${sql.raw(String(TAX_NAME_MAX_LENGTH))}`),
        check("ck_tax_party_profile_cert_len", sql`${t.exemptionReference} IS NULL OR char_length(${t.exemptionReference}) BETWEEN 1 AND ${sql.raw(String(TAX_REFERENCE_MAX_LENGTH))}`),
        check(
            "ck_tax_party_profile_cert_range",
            sql`${t.exemptionValidFrom} IS NULL OR ${t.exemptionValidTo} IS NULL OR ${t.exemptionValidTo} >= ${t.exemptionValidFrom}`
        ),
    ]
)
export type TaxPartyProfile = typeof taxPartyProfiles.$inferSelect
export type NewTaxPartyProfile = typeof taxPartyProfiles.$inferInsert

/**
 * TAX_POLICIES: organization level rounding policy, one row per organization (D-TAX-4).
 * Integrity: ux_tax_policy_org (org_id), rounding_mode is PER_LINE (default) or PER_DOCUMENT.
 * Rounding is half up on minor units and is not a column, it is the only mode.
 * Not expressible here: a missing row means the default policy, the service reads it that way.
 */
export const taxPolicies = pgTable(
    "tax_policies",
    {
        id: pk(),
        orgId: orgRef(),
        roundingMode: text("rounding_mode").notNull().default("PER_LINE"),
        ...timestamps(),
    },
    (t) => [
        unique("ux_tax_policy_org").on(t.orgId),
        check("ck_tax_policy_rounding_mode", sql`${t.roundingMode} IN (${list(TAX_ROUNDING_MODES)})`),
    ]
)
export type TaxPolicy = typeof taxPolicies.$inferSelect
export type NewTaxPolicy = typeof taxPolicies.$inferInsert

/**
 * TAX_LINES: the tax snapshot of one document line component, written by the owning document in the
 * same transaction (T12). Rows are immutable: a posted document is never rewritten, a reversal or credit
 * note writes new rows from the original snapshot (T9).
 *
 * Integrity: composite FKs to tax_codes and tax_rates (restrict), document_type is from the contracts list,
 * amounts are bigint minor units (base_minor and tax_minor may be negative for returns), rate_bps is 0..10000,
 * ux_tax_line_doc_line_component (org_id, document_type, document_id, line_id, position) keeps one row per component,
 * ix_tax_line_doc (org_id, document_type, document_id) and ix_tax_line_code_date (org_id, tax_code_id, tax_date)
 * serve the document read and the reports.
 * Not expressible here: that the document id exists (it is a soft reference to the owning module's table,
 * which differs per document type), and that tax_line totals equal the journal totals (reconciliation, T7).
 */
export const taxLines = pgTable(
    "tax_lines",
    {
        id: pk(),
        orgId: orgRef(),
        documentType: text("document_type").notNull(),
        documentId: uuid("document_id").notNull(),
        lineId: uuid("line_id").notNull(),
        position: integer("position").notNull(),
        taxCodeId: uuid("tax_code_id").notNull(),
        rateVersionId: uuid("rate_version_id"),
        rateBps: integer("rate_bps").notNull(),
        behavior: text("behavior").notNull(),
        baseMinor: bigint("base_minor", { mode: "bigint" }).notNull(),
        taxMinor: bigint("tax_minor", { mode: "bigint" }).notNull(),
        recoverable: boolean("recoverable").notNull(),
        taxDate: date("tax_date", { mode: "string" }).notNull(),
        postedJournalId: uuid("posted_journal_id"),
        ...timestamps(),
    },
    (t) => [
        unique("ux_tax_line_doc_line_component").on(t.orgId, t.documentType, t.documentId, t.lineId, t.position),
        index("ix_tax_line_doc").on(t.orgId, t.documentType, t.documentId),
        index("ix_tax_line_code_date").on(t.orgId, t.taxCodeId, t.taxDate),
        foreignKey({ name: "fk_tax_line_code", columns: [t.orgId, t.taxCodeId], foreignColumns: [taxCodes.orgId, taxCodes.id] }).onDelete("restrict"),
        foreignKey({ name: "fk_tax_line_rate", columns: [t.orgId, t.rateVersionId], foreignColumns: [taxRates.orgId, taxRates.id] }).onDelete("restrict"),
        check("ck_tax_line_document_type", sql`${t.documentType} IN (${list(TAX_DOCUMENT_TYPES)})`),
        check("ck_tax_line_behavior", sql`${t.behavior} IN (${list(TAX_BEHAVIORS)})`),
        check("ck_tax_line_rate_bps", sql`${t.rateBps} BETWEEN 0 AND 10000`),
        check("ck_tax_line_position", sql`${t.position} >= 0`),
    ]
)
export type TaxLine = typeof taxLines.$inferSelect
export type NewTaxLine = typeof taxLines.$inferInsert
