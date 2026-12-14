import { sql } from "drizzle-orm"
import { bigint, boolean, check, foreignKey, index, integer, numeric, pgTable, text, unique, uniqueIndex, uuid } from "drizzle-orm/pg-core"
import {
  BOM_CODE_MAX_LENGTH,
  BOM_LINE_NOTES_MAX_LENGTH,
  BOM_COST_LINE_DESCRIPTION_MAX_LENGTH,
  BOM_NAME_MAX_LENGTH,
  BOM_NOTES_MAX_LENGTH,
} from "@avuny/contracts/bill-of-materials"
import { conversionFactor, lengthBetween, pk, quantity, timestamps } from "../_helpers.js"
import { orgRef } from "../organization/organizations.js"
import { items } from "../item/item.js"
import { users } from "../user/users.js"
import { assemblyCostTypes } from "./assembly-cost-type.js"

/**
 * BILLS_OF_MATERIALS: one reusable recipe header per output item (SPEC section 2). Master data only:
 * no stock, no cost layers, no journal. Several BOMs may exist per output item; at most one active one
 * is the default (partial unique index, R9). Base output quantity is stored next to the entered unit and
 * its conversion snapshot so a later unit change does not rewrite the recipe.
 * Integrity: code unique per organization case-insensitively; composite FK (org_id, output_item_id) to
 * items; lengths checked. Not expressible here: output item must be active, inventory tracked and
 * can_assembled (R2, service enforced), and the cycle rule (R8, service enforced).
 */
export const billsOfMaterials = pgTable(
  "bills_of_materials",
  {
    id: pk(),
    orgId: orgRef(),
    code: text("code").notNull(),
    name: text("name").notNull(),
    outputItemId: uuid("output_item_id").notNull(),
    outputUnitId: uuid("output_unit_id").notNull(),
    outputQty: quantity("output_qty").notNull(),
    outputConversionFactorSnapshot: conversionFactor("output_conversion_factor_snapshot"),
    outputBaseQty: quantity("output_base_qty").notNull(),
    isDefault: boolean("is_default").notNull().default(false),
    isActive: boolean("is_active").notNull().default(true),
    notes: text("notes"),
    createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
    updatedBy: uuid("updated_by").references(() => users.id, { onDelete: "set null" }),
    ...timestamps(),
  },
  (t) => [
    unique("ux_bom_org_id").on(t.orgId, t.id),
    uniqueIndex("ux_bom_org_code").on(t.orgId, sql`lower(${t.code})`),
    index("ix_bom_org_output_item").on(t.orgId, t.outputItemId),
    index("ix_bom_org_active").on(t.orgId, t.isActive),
    // R9: at most one active default per output item.
    uniqueIndex("ux_bom_org_output_default")
      .on(t.orgId, t.outputItemId)
      .where(sql`${t.isDefault} and ${t.isActive}`),
    foreignKey({
      name: "fk_bom_output_item",
      columns: [t.orgId, t.outputItemId],
      foreignColumns: [items.orgId, items.id],
    }).onDelete("restrict"),
    check("ck_bom_code_len", lengthBetween(t.code, 1, BOM_CODE_MAX_LENGTH)),
    check("ck_bom_name_len", lengthBetween(t.name, 1, BOM_NAME_MAX_LENGTH)),
    check("ck_bom_notes_len", sql`${t.notes} is null or char_length(${t.notes}) <= ${sql.raw(String(BOM_NOTES_MAX_LENGTH))}`),
    check("ck_bom_output_qty_positive", sql`${t.outputQty} > 0`),
    check("ck_bom_output_base_qty_positive", sql`${t.outputBaseQty} > 0`),
  ]
)
export type BillOfMaterials = typeof billsOfMaterials.$inferSelect
export type NewBillOfMaterials = typeof billsOfMaterials.$inferInsert

/**
 * BOM_LINES: one component item per line (R6: unique (bom_id, item_id)) with the entered quantity and
 * unit, the conversion snapshot and the base quantity orders scale. Scrap percent raises consumption:
 * consumed = base qty x (1 + scrap / 100) (R7).
 * Integrity: composite FKs to the BOM and to items; quantity positive; scrap 0..100 with 2 decimals.
 * Not expressible here: component must be an active, inventory-tracked, non-service item (R5, service).
 */
export const bomLines = pgTable(
  "bom_lines",
  {
    id: pk(),
    orgId: orgRef(),
    bomId: uuid("bom_id").notNull(),
    lineNo: integer("line_no").notNull(),
    itemId: uuid("item_id").notNull(),
    unitId: uuid("unit_id").notNull(),
    qty: quantity("qty").notNull(),
    conversionFactorSnapshot: conversionFactor("conversion_factor_snapshot"),
    baseQty: quantity("base_qty").notNull(),
    scrapPercent: numeric("scrap_percent", { precision: 5, scale: 2 }).notNull().default("0"),
    notes: text("notes"),
    ...timestamps(),
  },
  (t) => [
    unique("ux_bom_line_org_id").on(t.orgId, t.id),
    unique("ux_bom_line_bom_item").on(t.bomId, t.itemId),
    unique("ux_bom_line_bom_line_no").on(t.bomId, t.lineNo),
    index("ix_bom_line_org_item").on(t.orgId, t.itemId),
    foreignKey({
      name: "fk_bom_line_bom",
      columns: [t.orgId, t.bomId],
      foreignColumns: [billsOfMaterials.orgId, billsOfMaterials.id],
    }).onDelete("cascade"),
    foreignKey({
      name: "fk_bom_line_item",
      columns: [t.orgId, t.itemId],
      foreignColumns: [items.orgId, items.id],
    }).onDelete("restrict"),
    check("ck_bom_line_qty_positive", sql`${t.qty} > 0`),
    check("ck_bom_line_base_qty_positive", sql`${t.baseQty} > 0`),
    check("ck_bom_line_scrap", sql`${t.scrapPercent} >= 0 and ${t.scrapPercent} <= 100`),
    check("ck_bom_line_notes_len", sql`${t.notes} is null or char_length(${t.notes}) <= ${sql.raw(String(BOM_LINE_NOTES_MAX_LENGTH))}`),
  ]
)
export type BomLine = typeof bomLines.$inferSelect
export type NewBomLine = typeof bomLines.$inferInsert

/**
 * BOM_COST_LINES: extra non-stock cost (labor, machine, overhead, service) by cost type (R10). The
 * amount is in the organization currency minor units; quantity and rate are informational and must
 * multiply to the amount when both are present (service enforced). scales_with_qty tells the estimate
 * and the order whether the amount scales with the produced quantity.
 */
export const bomCostLines = pgTable(
  "bom_cost_lines",
  {
    id: pk(),
    orgId: orgRef(),
    bomId: uuid("bom_id").notNull(),
    lineNo: integer("line_no").notNull(),
    costTypeId: uuid("cost_type_id").notNull(),
    description: text("description"),
    quantity: quantity("quantity"),
    rateMinor: bigint("rate_minor", { mode: "number" }),
    amountMinor: bigint("amount_minor", { mode: "number" }).notNull(),
    scalesWithQty: boolean("scales_with_qty").notNull().default(true),
    ...timestamps(),
  },
  (t) => [
    unique("ux_bom_cost_line_org_id").on(t.orgId, t.id),
    unique("ux_bom_cost_line_bom_line_no").on(t.bomId, t.lineNo),
    index("ix_bom_cost_line_org_type").on(t.orgId, t.costTypeId),
    foreignKey({
      name: "fk_bom_cost_line_bom",
      columns: [t.orgId, t.bomId],
      foreignColumns: [billsOfMaterials.orgId, billsOfMaterials.id],
    }).onDelete("cascade"),
    foreignKey({
      name: "fk_bom_cost_line_type",
      columns: [t.orgId, t.costTypeId],
      foreignColumns: [assemblyCostTypes.orgId, assemblyCostTypes.id],
    }).onDelete("restrict"),
    check("ck_bom_cost_line_amount", sql`${t.amountMinor} >= 0`),
    check("ck_bom_cost_line_quantity", sql`${t.quantity} is null or ${t.quantity} >= 0`),
    check("ck_bom_cost_line_rate", sql`${t.rateMinor} is null or ${t.rateMinor} >= 0`),
    check("ck_bom_cost_line_description_len", sql`${t.description} is null or char_length(${t.description}) <= ${sql.raw(String(BOM_COST_LINE_DESCRIPTION_MAX_LENGTH))}`),
  ]
)
export type BomCostLine = typeof bomCostLines.$inferSelect
export type NewBomCostLine = typeof bomCostLines.$inferInsert
