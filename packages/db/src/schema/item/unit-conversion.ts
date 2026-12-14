import { sql } from "drizzle-orm"
import { boolean, check, index, pgTable, unique, uuid } from "drizzle-orm/pg-core"
import { conversionFactor, pk, timestamps } from "../_helpers.js"
import { orgRef } from "../organization/organizations.js"
import { units } from "./unit.js"

/**
 * UNIT_CONVERSIONS: global conversion rules between two units of the same type, per organization
 * (#565). Reads "1 from-unit = factor to-units" (1 kg = 1000 g). The reverse direction is
 * derived as 1 / factor, so one row covers both ways.
 *
 * Direct rules only, there is no chaining (kg to g and g to mg does not give kg to mg).
 * Applies to single-unit items only; a collection factor wins over a global rule.
 * Editing or deleting a rule never rewrites history: documents keep their own unit and factor
 * snapshot.
 *
 * Not expressible here (service layer): both units have the same `type`, and the reverse
 * pair (to, from) is not stored as a second rule.
 */
export const unitConversions = pgTable(
    "unit_conversions",
    {
        id: pk(),
        orgId: orgRef(),
        fromUnitId: uuid("from_unit_id")
            .notNull()
            .references(() => units.id, { onDelete: "restrict" }),
        toUnitId: uuid("to_unit_id")
            .notNull()
            .references(() => units.id, { onDelete: "restrict" }),
        factor: conversionFactor("factor"),
        isActive: boolean("is_active").notNull().default(true),
        ...timestamps(),
    },
    (t) => [
        unique("ux_unit_conversion_org_pair").on(t.orgId, t.fromUnitId, t.toUnitId),
        index("ix_unit_conversion_org").on(t.orgId),
        index("ix_unit_conversion_to_unit").on(t.toUnitId),
        check("ck_unit_conversion_factor", sql`${t.factor} > 0`),
        check("ck_unit_conversion_distinct_units", sql`${t.fromUnitId} <> ${t.toUnitId}`),
    ]
)

export type UnitConversion = typeof unitConversions.$inferSelect
export type NewUnitConversion = typeof unitConversions.$inferInsert
