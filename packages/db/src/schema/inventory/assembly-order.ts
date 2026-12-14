import { sql } from "drizzle-orm"
import {
  bigint,
  boolean,
  char,
  check,
  date,
  foreignKey,
  index,
  integer,
  pgEnum,
  pgTable,
  text,
  unique,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core"
import {
  ASSEMBLY_BATCH_NUMBER_MAX_LENGTH,
  ASSEMBLY_COMPONENT_NOTES_MAX_LENGTH,
  ASSEMBLY_COST_LINE_DESCRIPTION_MAX_LENGTH,
  ASSEMBLY_ORDER_MODES,
  ASSEMBLY_ORDER_NOTES_MAX_LENGTH,
  ASSEMBLY_ORDER_NUMBER_SQL_PATTERN,
  ASSEMBLY_ORDER_STATUSES,
  ASSEMBLY_REVERSE_REASON_MAX_LENGTH,
} from "@avuny/contracts/assembly-order"
import { conversionFactor, money, matchesRegex, pk, quantity, timestamps, timestamptz } from "../_helpers.js"
import { orgRef } from "../organization/organizations.js"
import { items } from "../item/item.js"
import { units } from "../item/unit.js"
import { users } from "../user/users.js"
import { warehouseLocations, warehouses } from "../warehouse/warehouse.js"
import { assemblyCostTypes } from "./assembly-cost-type.js"
import { batches } from "./batch.js"
import { inventoryCostLayers } from "./inventory-costing.js"
import { stockMovementLines, stockMovements } from "./stock-movement.js"
import { journalEntries } from "../accounting/journal-entries.js"

const sqlNum = (n: number) => sql.raw(String(n))

export const assemblyOrderStatusEnum = pgEnum("assembly_order_status", ASSEMBLY_ORDER_STATUSES)

/**
 * ASSEMBLY_ORDERS: the posting document of the assembly module (SPEC section 2, 3, 5.2).
 * A draft changes nothing; posting writes two stock movements (`assembly_consume`, `assembly_produce`),
 * the consumptions and the output layer through the costing engine, plus one journal for the additional
 * cost. Reversal is allowed only while the whole output is untouched (R28).
 * Integrity: unique number per organization, composite FKs to the warehouse, the two movements and the
 * journal entry; posted fields are all set or all null and match the status; number format and text
 * lengths checked. Not expressible here: status transitions, the single-output rule (R4), item flags,
 * stock sufficiency, the costing rules and the transaction that ties the writes together. The service owns them.
 */
export const assemblyOrders = pgTable(
  "assembly_orders",
  {
    id: pk(),
    orgId: orgRef(),
    number: text("number").notNull(),
    status: assemblyOrderStatusEnum("status").notNull().default("DRAFT"),
    /** R35: reserved for staged production; v1 accepts SINGLE_STEP only. */
    mode: text("mode").notNull().default("SINGLE_STEP"),
    warehouseId: uuid("warehouse_id").notNull(),
    /** R24: date only, judged in the organization's time zone, never UTC. */
    assemblyDate: date("assembly_date").notNull(),
    bomId: uuid("bom_id"),
    notes: text("notes"),
    currency: char("currency", { length: 3 }),
    materialCostMinor: bigint("material_cost_minor", { mode: "number" }),
    additionalCostMinor: bigint("additional_cost_minor", { mode: "number" }),
    totalCostMinor: bigint("total_cost_minor", { mode: "number" }),
    consumeMovementId: uuid("consume_movement_id"),
    produceMovementId: uuid("produce_movement_id"),
    journalEntryId: uuid("journal_entry_id"),
    postedAt: timestamptz("posted_at"),
    postedBy: uuid("posted_by").references(() => users.id, { onDelete: "set null" }),
    reversedAt: timestamptz("reversed_at"),
    reversedBy: uuid("reversed_by").references(() => users.id, { onDelete: "set null" }),
    reverseReason: text("reverse_reason"),
    cancelledAt: timestamptz("cancelled_at"),
    createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
    updatedBy: uuid("updated_by").references(() => users.id, { onDelete: "set null" }),
    ...timestamps(),
  },
  (t) => [
    unique("ux_assembly_order_org_id").on(t.orgId, t.id),
    unique("ux_assembly_order_org_number").on(t.orgId, t.number),
    index("ix_assembly_order_org_status_date").on(t.orgId, t.status, t.assemblyDate),
    index("ix_assembly_order_org_bom").on(t.orgId, t.bomId),
    index("ix_assembly_order_org_warehouse").on(t.orgId, t.warehouseId),
    foreignKey({
      name: "fk_assembly_order_warehouse",
      columns: [t.orgId, t.warehouseId],
      foreignColumns: [warehouses.orgId, warehouses.id],
    }).onDelete("restrict"),
    foreignKey({
      name: "fk_assembly_order_consume_movement",
      columns: [t.orgId, t.consumeMovementId],
      foreignColumns: [stockMovements.orgId, stockMovements.id],
    }).onDelete("restrict"),
    foreignKey({
      name: "fk_assembly_order_produce_movement",
      columns: [t.orgId, t.produceMovementId],
      foreignColumns: [stockMovements.orgId, stockMovements.id],
    }).onDelete("restrict"),
    foreignKey({
      name: "fk_assembly_order_journal_entry",
      columns: [t.orgId, t.journalEntryId],
      foreignColumns: [journalEntries.orgId, journalEntries.id],
    }).onDelete("restrict"),
    check("ck_assembly_order_number_fmt", matchesRegex(t.number, ASSEMBLY_ORDER_NUMBER_SQL_PATTERN)),
    check(
      "ck_assembly_order_mode",
      sql`${t.mode} in (${sql.raw(ASSEMBLY_ORDER_MODES.map((m) => `'${m}'`).join(", "))})`
    ),
    check(
      "ck_assembly_order_notes_len",
      sql`${t.notes} is null or char_length(${t.notes}) <= ${sqlNum(ASSEMBLY_ORDER_NOTES_MAX_LENGTH)}`
    ),
    check(
      "ck_assembly_order_reverse_reason_len",
      sql`${t.reverseReason} is null or char_length(${t.reverseReason}) <= ${sqlNum(ASSEMBLY_REVERSE_REASON_MAX_LENGTH)}`
    ),
    check("ck_assembly_order_currency_fmt", sql`${t.currency} is null or ${t.currency} ~ '^[A-Z]{3}$'`),
    // SPEC 5.3: the posted fields are all set or all null, and match the status.
    check(
      "ck_assembly_order_posted_fields",
      sql`(${t.status} in ('DRAFT', 'CANCELLED')
            and ${t.currency} is null and ${t.materialCostMinor} is null and ${t.additionalCostMinor} is null
            and ${t.totalCostMinor} is null and ${t.consumeMovementId} is null and ${t.produceMovementId} is null
            and ${t.postedAt} is null)
          or (${t.status} in ('POSTED', 'REVERSED')
            and ${t.currency} is not null and ${t.materialCostMinor} is not null and ${t.additionalCostMinor} is not null
            and ${t.totalCostMinor} is not null and ${t.consumeMovementId} is not null
            and ${t.produceMovementId} is not null and ${t.postedAt} is not null)`
    ),
    check(
      "ck_assembly_order_reversed_fields",
      sql`(${t.status} = 'REVERSED' and ${t.reversedAt} is not null) or (${t.status} <> 'REVERSED' and ${t.reversedAt} is null)`
    ),
  ]
)
export type AssemblyOrder = typeof assemblyOrders.$inferSelect
export type NewAssemblyOrder = typeof assemblyOrders.$inferInsert

/**
 * ASSEMBLY_ORDER_COMPONENTS: the planned consumption, editable while DRAFT (SPEC 5.2).
 * `planned_base_qty` is what the BOM scaling produced and is never edited; `base_qty` is what will be
 * consumed and the user may change it. A null `batch_id` means the service picks the batches (R12).
 * Integrity: composite FKs keep item, warehouse, location and batch in the same organization, and the
 * location FK pins the location to the order's warehouse (R7). Unique line numbers and one line per
 * (item, location, batch). Not expressible here: item flags, batch status, stock sufficiency.
 */
export const assemblyOrderComponents = pgTable(
  "assembly_order_components",
  {
    id: pk(),
    orgId: orgRef(),
    assemblyOrderId: uuid("assembly_order_id").notNull(),
    lineNo: integer("line_no").notNull(),
    itemId: uuid("item_id").notNull(),
    warehouseId: uuid("warehouse_id").notNull(),
    fromLocationId: uuid("from_location_id").notNull(),
    batchId: uuid("batch_id"),
    unitId: uuid("unit_id")
      .notNull()
      .references(() => units.id, { onDelete: "restrict" }),
    qty: quantity("qty").notNull(),
    conversionFactorSnapshot: conversionFactor("conversion_factor_snapshot"),
    baseQty: quantity("base_qty").notNull(),
    plannedBaseQty: quantity("planned_base_qty"),
    bomLineId: uuid("bom_line_id"),
    notes: text("notes"),
    ...timestamps(),
  },
  (t) => [
    unique("ux_assembly_component_org_id").on(t.orgId, t.id),
    unique("ux_assembly_component_line_no").on(t.assemblyOrderId, t.lineNo),
    uniqueIndex("ux_assembly_component_dimensions").on(
      t.assemblyOrderId,
      t.itemId,
      t.fromLocationId,
      sql`coalesce(${t.batchId}, '00000000-0000-0000-0000-000000000000'::uuid)`
    ),
    index("ix_assembly_component_org_order").on(t.orgId, t.assemblyOrderId),
    index("ix_assembly_component_org_item").on(t.orgId, t.itemId),
    foreignKey({
      name: "fk_assembly_component_order",
      columns: [t.orgId, t.assemblyOrderId],
      foreignColumns: [assemblyOrders.orgId, assemblyOrders.id],
    }).onDelete("cascade"),
    foreignKey({
      name: "fk_assembly_component_item",
      columns: [t.orgId, t.itemId],
      foreignColumns: [items.orgId, items.id],
    }).onDelete("restrict"),
    foreignKey({
      name: "fk_assembly_component_location",
      columns: [t.orgId, t.warehouseId, t.fromLocationId],
      foreignColumns: [warehouseLocations.orgId, warehouseLocations.warehouseId, warehouseLocations.id],
    }).onDelete("restrict"),
    foreignKey({
      name: "fk_assembly_component_batch",
      columns: [t.orgId, t.itemId, t.batchId],
      foreignColumns: [batches.orgId, batches.itemId, batches.id],
    }).onDelete("restrict"),
    check("ck_assembly_component_qty_positive", sql`${t.qty} > 0`),
    check("ck_assembly_component_base_qty_positive", sql`${t.baseQty} > 0`),
    check("ck_assembly_component_planned_positive", sql`${t.plannedBaseQty} is null or ${t.plannedBaseQty} > 0`),
    check(
      "ck_assembly_component_notes_len",
      sql`${t.notes} is null or char_length(${t.notes}) <= ${sqlNum(ASSEMBLY_COMPONENT_NOTES_MAX_LENGTH)}`
    ),
  ]
)
export type AssemblyOrderComponent = typeof assemblyOrderComponents.$inferSelect
export type NewAssemblyOrderComponent = typeof assemblyOrderComponents.$inferInsert

/**
 * ASSEMBLY_ORDER_OUTPUTS: what to produce. Exactly one row in v1 (service rule R4, no unique index so a
 * later multi-output rule needs no migration). The result columns are filled at post (SPEC 5.2).
 * Integrity: composite FKs keep item, warehouse, location and the result batch in the same organization;
 * the location FK pins the output location to the order's warehouse (R7).
 */
export const assemblyOrderOutputs = pgTable(
  "assembly_order_outputs",
  {
    id: pk(),
    orgId: orgRef(),
    assemblyOrderId: uuid("assembly_order_id").notNull(),
    lineNo: integer("line_no").notNull(),
    itemId: uuid("item_id").notNull(),
    warehouseId: uuid("warehouse_id").notNull(),
    toLocationId: uuid("to_location_id").notNull(),
    unitId: uuid("unit_id")
      .notNull()
      .references(() => units.id, { onDelete: "restrict" }),
    qty: quantity("qty").notNull(),
    conversionFactorSnapshot: conversionFactor("conversion_factor_snapshot"),
    baseQty: quantity("base_qty").notNull(),
    batchNumber: text("batch_number"),
    expiresOn: date("expires_on"),
    resultBatchId: uuid("result_batch_id"),
    resultMovementLineId: uuid("result_movement_line_id"),
    resultCostLayerId: uuid("result_cost_layer_id"),
    resultValueMinor: bigint("result_value_minor", { mode: "number" }),
    ...timestamps(),
  },
  (t) => [
    unique("ux_assembly_output_org_id").on(t.orgId, t.id),
    unique("ux_assembly_output_line_no").on(t.assemblyOrderId, t.lineNo),
    index("ix_assembly_output_org_order").on(t.orgId, t.assemblyOrderId),
    index("ix_assembly_output_org_item").on(t.orgId, t.itemId),
    index("ix_assembly_output_org_batch").on(t.orgId, t.resultBatchId),
    foreignKey({
      name: "fk_assembly_output_order",
      columns: [t.orgId, t.assemblyOrderId],
      foreignColumns: [assemblyOrders.orgId, assemblyOrders.id],
    }).onDelete("cascade"),
    foreignKey({
      name: "fk_assembly_output_item",
      columns: [t.orgId, t.itemId],
      foreignColumns: [items.orgId, items.id],
    }).onDelete("restrict"),
    foreignKey({
      name: "fk_assembly_output_location",
      columns: [t.orgId, t.warehouseId, t.toLocationId],
      foreignColumns: [warehouseLocations.orgId, warehouseLocations.warehouseId, warehouseLocations.id],
    }).onDelete("restrict"),
    foreignKey({
      name: "fk_assembly_output_result_batch",
      columns: [t.orgId, t.itemId, t.resultBatchId],
      foreignColumns: [batches.orgId, batches.itemId, batches.id],
    }).onDelete("restrict"),
    foreignKey({
      name: "fk_assembly_output_result_line",
      columns: [t.orgId, t.resultMovementLineId],
      foreignColumns: [stockMovementLines.orgId, stockMovementLines.id],
    }).onDelete("restrict"),
    foreignKey({
      name: "fk_assembly_output_result_layer",
      columns: [t.orgId, t.resultCostLayerId],
      foreignColumns: [inventoryCostLayers.orgId, inventoryCostLayers.id],
    }).onDelete("restrict"),
    check("ck_assembly_output_qty_positive", sql`${t.qty} > 0`),
    check("ck_assembly_output_base_qty_positive", sql`${t.baseQty} > 0`),
    check(
      "ck_assembly_output_batch_number_len",
      sql`${t.batchNumber} is null or char_length(${t.batchNumber}) <= ${sqlNum(ASSEMBLY_BATCH_NUMBER_MAX_LENGTH)}`
    ),
    check("ck_assembly_output_result_value", sql`${t.resultValueMinor} is null or ${t.resultValueMinor} >= 0`),
  ]
)
export type AssemblyOrderOutput = typeof assemblyOrderOutputs.$inferSelect
export type NewAssemblyOrderOutput = typeof assemblyOrderOutputs.$inferInsert

/**
 * ASSEMBLY_ORDER_COST_LINES: additional non-stock cost (labor, machine, overhead, service) by cost type
 * (R21). Amount is in organization currency minor units; quantity and rate are informational and must
 * multiply to the amount when both are present (service enforced, same rule as the BOM).
 */
export const assemblyOrderCostLines = pgTable(
  "assembly_order_cost_lines",
  {
    id: pk(),
    orgId: orgRef(),
    assemblyOrderId: uuid("assembly_order_id").notNull(),
    lineNo: integer("line_no").notNull(),
    costTypeId: uuid("cost_type_id").notNull(),
    description: text("description"),
    quantity: quantity("quantity"),
    rateMinor: bigint("rate_minor", { mode: "number" }),
    amountMinor: bigint("amount_minor", { mode: "number" }).notNull(),
    scalesWithQty: boolean("scales_with_qty").notNull().default(false),
    ...timestamps(),
  },
  (t) => [
    unique("ux_assembly_cost_line_org_id").on(t.orgId, t.id),
    unique("ux_assembly_cost_line_line_no").on(t.assemblyOrderId, t.lineNo),
    index("ix_assembly_cost_line_org_type").on(t.orgId, t.costTypeId),
    foreignKey({
      name: "fk_assembly_cost_line_order",
      columns: [t.orgId, t.assemblyOrderId],
      foreignColumns: [assemblyOrders.orgId, assemblyOrders.id],
    }).onDelete("cascade"),
    foreignKey({
      name: "fk_assembly_cost_line_type",
      columns: [t.orgId, t.costTypeId],
      foreignColumns: [assemblyCostTypes.orgId, assemblyCostTypes.id],
    }).onDelete("restrict"),
    check("ck_assembly_cost_line_amount", sql`${t.amountMinor} >= 0`),
    check("ck_assembly_cost_line_quantity", sql`${t.quantity} is null or ${t.quantity} >= 0`),
    check("ck_assembly_cost_line_rate", sql`${t.rateMinor} is null or ${t.rateMinor} >= 0`),
    check(
      "ck_assembly_cost_line_description_len",
      sql`${t.description} is null or char_length(${t.description}) <= ${sqlNum(ASSEMBLY_COST_LINE_DESCRIPTION_MAX_LENGTH)}`
    ),
  ]
)
export type AssemblyOrderCostLine = typeof assemblyOrderCostLines.$inferSelect
export type NewAssemblyOrderCostLine = typeof assemblyOrderCostLines.$inferInsert

/**
 * ASSEMBLY_ORDER_CONSUMPTIONS: one row per component batch and location actually consumed, with the cost
 * the engine allocated (SPEC 5.2, append only, written at post). `posting_seq` is always 1 in v1; staged
 * production adds more events per order. Trace reads these rows, not movements by order id (R35).
 * Integrity: composite FKs to the order, the component line, the item, the batch and the movement line;
 * positive quantity and non-negative value; one row per movement line.
 */
export const assemblyOrderConsumptions = pgTable(
  "assembly_order_consumptions",
  {
    id: pk(),
    orgId: orgRef(),
    assemblyOrderId: uuid("assembly_order_id").notNull(),
    componentId: uuid("component_id").notNull(),
    itemId: uuid("item_id").notNull(),
    fromLocationId: uuid("from_location_id").notNull(),
    batchId: uuid("batch_id"),
    baseQty: quantity("base_qty").notNull(),
    postingSeq: integer("posting_seq").notNull().default(1),
    movementLineId: uuid("movement_line_id").notNull(),
    valueMinor: money("value_minor"),
    ...timestamps(),
  },
  (t) => [
    unique("ux_assembly_consumption_org_id").on(t.orgId, t.id),
    unique("ux_assembly_consumption_movement_line").on(t.orgId, t.movementLineId),
    index("ix_assembly_consumption_org_order").on(t.orgId, t.assemblyOrderId),
    index("ix_assembly_consumption_org_batch").on(t.orgId, t.batchId),
    index("ix_assembly_consumption_org_item").on(t.orgId, t.itemId),
    foreignKey({
      name: "fk_assembly_consumption_order",
      columns: [t.orgId, t.assemblyOrderId],
      foreignColumns: [assemblyOrders.orgId, assemblyOrders.id],
    }).onDelete("restrict"),
    foreignKey({
      name: "fk_assembly_consumption_component",
      columns: [t.orgId, t.componentId],
      foreignColumns: [assemblyOrderComponents.orgId, assemblyOrderComponents.id],
    }).onDelete("restrict"),
    foreignKey({
      name: "fk_assembly_consumption_item",
      columns: [t.orgId, t.itemId],
      foreignColumns: [items.orgId, items.id],
    }).onDelete("restrict"),
    foreignKey({
      name: "fk_assembly_consumption_batch",
      columns: [t.orgId, t.itemId, t.batchId],
      foreignColumns: [batches.orgId, batches.itemId, batches.id],
    }).onDelete("restrict"),
    foreignKey({
      name: "fk_assembly_consumption_movement_line",
      columns: [t.orgId, t.movementLineId],
      foreignColumns: [stockMovementLines.orgId, stockMovementLines.id],
    }).onDelete("restrict"),
    check("ck_assembly_consumption_qty_positive", sql`${t.baseQty} > 0`),
    check("ck_assembly_consumption_value", sql`${t.valueMinor} >= 0`),
    check("ck_assembly_consumption_seq", sql`${t.postingSeq} >= 1`),
  ]
)
export type AssemblyOrderConsumption = typeof assemblyOrderConsumptions.$inferSelect
export type NewAssemblyOrderConsumption = typeof assemblyOrderConsumptions.$inferInsert
