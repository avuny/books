import { sql } from "drizzle-orm"
import { boolean, check, date, foreignKey, index, integer, jsonb, pgTable, text, unique, uniqueIndex, uuid } from "drizzle-orm/pg-core"
import {
    TAX_CODE_KINDS,
    TAX_CODE_MAX_LENGTH,
    TAX_CODE_STATUSES,
    TAX_DIRECTIONS,
    TAX_BEHAVIORS,
    TAX_NAME_MAX_LENGTH,
    TAX_NOTE_MAX_LENGTH,
    TAX_RATE_BPS_MAX,
    TAX_RATE_BPS_MIN,
    TAX_SOURCE_REF_MAX_LENGTH,
    TAX_WITHHOLDING_BASES,
} from "@avuny/contracts/tax"
import { lengthBetween, pk, timestamps, timestamptz } from "../_helpers.js"
import { orgRef } from "../organization/organizations.js"

const list = (values: readonly string[]) => sql.raw(values.map((v) => `'${v}'`).join(", "))

/**
 * TAX_CODES: one tax definition of an organization (VAT, withholding, income, table, stamp, other).
 *
 * Flow: created DRAFT from the tax settings. A statutory kind goes ACTIVE only after a sign-off by a
 * person (signed_off_by, signed_off_at). A bot never signs off (D-TAX-3). INACTIVE hides the code from
 * new documents, existing documents keep it (T15). A code used by a document is never deleted.
 *
 * Integrity:
 *  - ux_tax_code_org_id (org_id, id) is the composite FK target for rates, groups, rules and tax lines.
 *  - ux_tax_code_org_code (org_id, lower(code)) keeps the code unique per organization.
 *  - kind, direction, behavior, status and withholding_base are text plus CHECKs built from contracts.
 *  - ck_tax_code_withholding_base: a WITHHELD code has a withholding base, any other code has none.
 *  - ck_tax_code_active_signoff: an ACTIVE statutory code has signed_off_by and signed_off_at set.
 *  - system_key marks seeded rows (T6) and is unique per organization when set.
 *
 * Not expressible here: that signed_off_by is a person and not a bot (service and permission),
 * that a code used by a document cannot be deleted (service).
 */
export const taxCodes = pgTable(
    "tax_codes",
    {
        id: pk(),
        orgId: orgRef(),
        code: text("code").notNull(),
        nameEn: text("name_en").notNull(),
        nameAr: text("name_ar").notNull(),
        // Scalable translations map (#2075). Holds non-base locales only; `name_en`
        // stays the canonical base until the rename step. `name_ar` is the legacy
        // column and is still written and read until the drop slice. Label copy is
        // left empty for the owner: this slice ships the mechanism only.
        nameTranslations: jsonb("name_translations")
            .$type<Record<string, string>>()
            .notNull()
            .default({}),
        kind: text("kind").notNull(),
        direction: text("direction").notNull(),
        behavior: text("behavior").notNull(),
        withholdingBase: text("withholding_base"),
        recoverable: boolean("recoverable").notNull().default(true),
        status: text("status").notNull().default("DRAFT"),
        sourceRef: text("source_ref"),
        systemKey: text("system_key"),
        signedOffBy: uuid("signed_off_by"),
        signedOffAt: timestamptz("signed_off_at"),
        ...timestamps(),
    },
    (t) => [
        unique("ux_tax_code_org_id").on(t.orgId, t.id),
        uniqueIndex("ux_tax_code_org_code").on(t.orgId, sql`lower(${t.code})`),
        uniqueIndex("ux_tax_code_org_system_key").on(t.orgId, t.systemKey).where(sql`${t.systemKey} IS NOT NULL`),
        index("ix_tax_code_org_status").on(t.orgId, t.status),
        index("ix_tax_code_org_name_ar").on(
            t.orgId,
            sql`lower(coalesce(${t.nameTranslations}->>'ar', ${t.nameEn}))`
        ),
        check("ck_tax_code_code_len", lengthBetween(t.code, 1, TAX_CODE_MAX_LENGTH)),
        check("ck_tax_code_name_en_len", lengthBetween(t.nameEn, 1, TAX_NAME_MAX_LENGTH)),
        check("ck_tax_code_name_ar_len", lengthBetween(t.nameAr, 1, TAX_NAME_MAX_LENGTH)),
        check("ck_tax_code_source_ref_len", sql`${t.sourceRef} IS NULL OR char_length(${t.sourceRef}) BETWEEN 1 AND ${sql.raw(String(TAX_SOURCE_REF_MAX_LENGTH))}`),
        check("ck_tax_code_kind", sql`${t.kind} IN (${list(TAX_CODE_KINDS)})`),
        check("ck_tax_code_direction", sql`${t.direction} IN (${list(TAX_DIRECTIONS)})`),
        check("ck_tax_code_behavior", sql`${t.behavior} IN (${list(TAX_BEHAVIORS)})`),
        check("ck_tax_code_status", sql`${t.status} IN (${list(TAX_CODE_STATUSES)})`),
        check(
            "ck_tax_code_withholding_base",
            sql`(${t.behavior} = 'WITHHELD' AND ${t.withholdingBase} IN (${list(TAX_WITHHOLDING_BASES)})) OR (${t.behavior} <> 'WITHHELD' AND ${t.withholdingBase} IS NULL)`
        ),
        check(
            "ck_tax_code_active_signoff",
            sql`${t.status} <> 'ACTIVE' OR ${t.kind} = 'OTHER' OR (${t.signedOffBy} IS NOT NULL AND ${t.signedOffAt} IS NOT NULL)`
        ),
    ]
)
export type TaxCode = typeof taxCodes.$inferSelect
export type NewTaxCode = typeof taxCodes.$inferInsert

/**
 * TAX_RATES: the effective-dated rate of a tax code, in basis points (D-TAX-5).
 *
 * Flow: a rate change adds a row and closes the previous one in one transaction (T5). A row used by a
 * document is never edited, a correction is a new row. effective_to is exclusive, null means open ended.
 *
 * Integrity:
 *  - composite FK (org_id, tax_code_id) -> tax_codes (org_id, id), restrict.
 *  - ux_tax_rate_org_id (org_id, id) is the FK target for tax lines (rate_version_id).
 *  - ux_tax_rate_code_from (org_id, tax_code_id, effective_from): one row per start date.
 *  - ux_tax_rate_code_open (org_id, tax_code_id) where effective_to IS NULL: one open ended row per code.
 *  - ck_tax_rate_bps: 0..10000. ck_tax_rate_range: effective_to is after effective_from.
 *  - source_ref on the code carries the legal reference, note carries the reason for this row.
 *
 * Not expressible here: that ranges of one code do not overlap (TAX_RATE_OVERLAP). The service checks it
 * inside the transaction that locks the tax_codes row, so two writers cannot both pass.
 * An exclusion constraint would need the btree_gist extension, which this repo does not use.
 */
export const taxRates = pgTable(
    "tax_rates",
    {
        id: pk(),
        orgId: orgRef(),
        taxCodeId: uuid("tax_code_id").notNull(),
        rateBps: integer("rate_bps").notNull(),
        effectiveFrom: date("effective_from", { mode: "string" }).notNull(),
        effectiveTo: date("effective_to", { mode: "string" }),
        note: text("note"),
        ...timestamps(),
    },
    (t) => [
        unique("ux_tax_rate_org_id").on(t.orgId, t.id),
        unique("ux_tax_rate_code_from").on(t.orgId, t.taxCodeId, t.effectiveFrom),
        uniqueIndex("ux_tax_rate_code_open").on(t.orgId, t.taxCodeId).where(sql`${t.effectiveTo} IS NULL`),
        index("ix_tax_rate_code_from").on(t.orgId, t.taxCodeId, t.effectiveFrom),
        foreignKey({ name: "fk_tax_rate_code", columns: [t.orgId, t.taxCodeId], foreignColumns: [taxCodes.orgId, taxCodes.id] }).onDelete("restrict"),
        check(
            "ck_tax_rate_bps",
            sql`${t.rateBps} BETWEEN ${sql.raw(String(TAX_RATE_BPS_MIN))} AND ${sql.raw(String(TAX_RATE_BPS_MAX))}`
        ),
        check("ck_tax_rate_range", sql`${t.effectiveTo} IS NULL OR ${t.effectiveTo} > ${t.effectiveFrom}`),
        check("ck_tax_rate_note_len", sql`${t.note} IS NULL OR char_length(${t.note}) BETWEEN 1 AND ${sql.raw(String(TAX_NOTE_MAX_LENGTH))}`),
    ]
)
export type TaxRate = typeof taxRates.$inferSelect
export type NewTaxRate = typeof taxRates.$inferInsert
