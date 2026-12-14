import { sql } from "drizzle-orm"
import { bigint, boolean, check, foreignKey, index, pgEnum, pgTable, text, unique, uniqueIndex, uuid } from "drizzle-orm/pg-core"
import {
  ASSEMBLY_COST_KINDS,
  ASSEMBLY_COST_TYPE_CODE_MAX_LENGTH,
  ASSEMBLY_COST_TYPE_NAME_MAX_LENGTH,
  ASSEMBLY_COST_TYPE_NOTES_MAX_LENGTH,
  ASSEMBLY_COST_TYPE_UNIT_LABEL_MAX_LENGTH,
} from "@avuny/contracts/assembly-cost-type"
import { accounts } from "../accounting/accounts.js"
import { lengthBetween, pk, timestamps } from "../_helpers.js"
import { orgRef } from "../organization/organizations.js"
import { users } from "../user/users.js"

export const assemblyCostKindEnum = pgEnum("assembly_cost_kind", ASSEMBLY_COST_KINDS)

/**
 * ASSEMBLY_COST_TYPES: small organization-scoped catalog of non-stock cost kinds (labor, machine time,
 * overhead, outside service) that bill of materials lines and assembly order lines will name.
 * Reference data only: no balance, no journal. Flow: default rows (code is not null) are seeded lazily per
 * organization the first time types are listed or created; users add their own and deactivate what they no
 * longer use. Types referenced by a document are deactivated, never deleted.
 * Integrity: case-insensitive unique name per organization; unique (org_id, code) for the seeded rows;
 * unique (org_id, id) is the composite FK target for the documents that will reference a type;
 * name, code, unit label and notes lengths and a non-negative default rate are checked; the expense
 * account is an account of the same organization (composite FK, restrict).
 * Not expressible here: delete-while-referenced (service enforced once the referencing tables exist) and the
 * rule that seeded rows cannot be deleted (service enforced).
 */
export const assemblyCostTypes = pgTable(
  "assembly_cost_types",
  {
    id: pk(),
    orgId: orgRef(),
    code: text("code"),
    name: text("name").notNull(),
    kind: assemblyCostKindEnum("kind").notNull(),
    defaultRateMinor: bigint("default_rate_minor", { mode: "number" }),
    unitLabel: text("unit_label"),
    isActive: boolean("is_active").notNull().default(true),
    notes: text("notes"),
    /** Ledger account the absorbed cost is posted to (SPEC R5). Optional: the absorption report names types without one. */
    expenseAccountId: uuid("expense_account_id"),
    createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
    ...timestamps(),
  },
  (t) => [
    unique("ux_assembly_cost_type_org_id").on(t.orgId, t.id),
    unique("ux_assembly_cost_type_org_code").on(t.orgId, t.code),
    uniqueIndex("ux_assembly_cost_type_org_name").on(t.orgId, sql`lower(${t.name})`),
    index("ix_assembly_cost_type_org_active").on(t.orgId, t.isActive),
    index("ix_assembly_cost_type_org_expense_account").on(t.orgId, t.expenseAccountId),
    foreignKey({
      name: "fk_assembly_cost_type_expense_account",
      columns: [t.orgId, t.expenseAccountId],
      foreignColumns: [accounts.orgId, accounts.id],
    }).onDelete("restrict"),
    check("ck_assembly_cost_type_name_len", lengthBetween(t.name, 1, ASSEMBLY_COST_TYPE_NAME_MAX_LENGTH)),
    check("ck_assembly_cost_type_code_len", sql`${t.code} is null or char_length(${t.code}) between 1 and ${sql.raw(String(ASSEMBLY_COST_TYPE_CODE_MAX_LENGTH))}`),
    check(
      "ck_assembly_cost_type_unit_label_len",
      sql`${t.unitLabel} is null or char_length(${t.unitLabel}) between 1 and ${sql.raw(String(ASSEMBLY_COST_TYPE_UNIT_LABEL_MAX_LENGTH))}`
    ),
    check(
      "ck_assembly_cost_type_notes_len",
      sql`${t.notes} is null or char_length(${t.notes}) <= ${sql.raw(String(ASSEMBLY_COST_TYPE_NOTES_MAX_LENGTH))}`
    ),
    check("ck_assembly_cost_type_rate", sql`${t.defaultRateMinor} is null or ${t.defaultRateMinor} >= 0`),
  ]
)
export type AssemblyCostType = typeof assemblyCostTypes.$inferSelect
export type NewAssemblyCostType = typeof assemblyCostTypes.$inferInsert
