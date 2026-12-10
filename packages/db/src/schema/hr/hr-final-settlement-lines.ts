import { sql } from "drizzle-orm"
import {
    boolean,
    check,
    index,
    integer,
    jsonb,
    pgTable,
    text,
    unique,
    uuid,
} from "drizzle-orm/pg-core"
import {
    FINAL_SETTLEMENT_LINE_KINDS,
    FINAL_SETTLEMENT_LINE_LABEL_MAX_LENGTH,
    FINAL_SETTLEMENT_LINE_SOURCE_TYPES,
    FINAL_SETTLEMENT_NOTE_MAX_LENGTH,
} from "@avuny/contracts/onboarding"
import { lengthBetween, money, pk, softDelete, timestamps } from "../_helpers.js"
import { orgRef } from "../organization/organizations.js"

const kindList = sql.raw(
    FINAL_SETTLEMENT_LINE_KINDS.map((s) => `'${s}'`).join(", ")
)
const sourceTypeList = sql.raw(
    FINAL_SETTLEMENT_LINE_SOURCE_TYPES.map((s) => `'${s}'`).join(", ")
)

/**
 * HR_FINAL_SETTLEMENT_LINES: one row per proposed line of a final
 * settlement (HR 09, #473). Lines are proposals with cited sources,
 * never computed facts (D-ONB-1).
 *
 * Flow: Added to a DRAFT settlement only. Earnings are positive;
 * recoveries and deductions are negative (the sign is service-enforced,
 * so the schema stays permissive). Leave lines propose days
 * (`balance_half_units`) and a reviewer-entered amount — the amount is
 * never auto-computed because no daily-rate source exists (D-ONB-3).
 * Recovery lines are capped at the outstanding balance of their source
 * (D-ONB-4). Lines are never written off silently: an unrecovered
 * balance stays visible and the approval requires an explicit note
 * (SPEC §4 R3).
 *
 * Integrity:
 *  - ux_hr_final_settlement_line_org_id (org_id, id) is the composite
 *    FK target for future HR children of a line row.
 *  - settlement_id is a SOFT reference to hr_final_settlements.id: a
 *    plain uuid with NO foreign key. The owning service validates that
 *    the settlement exists in the same organization at creation.
 *  - source_id is a SOFT reference to the cited source (a leave type,
 *    loan or advance): a plain uuid with NO foreign key, null for
 *    MANUAL lines. The owning service validates that the source exists
 *    in the same organization when source_type is not MANUAL.
 *  - kind and source_type are text + CHECKs built from the contracts
 *    constants (SPEC §3), not pgEnums.
 *  - amount_minor is bigint minor units (H2: money is never float);
 *    balance_half_units is half-days of unused leave, null for
 *    non-leave lines.
 *  - source_data is the cited source's snapshot (jsonb, null for
 *    MANUAL lines); note is the reviewer note on the line;
 *    sort_order orders lines inside the settlement.
 *  - created_by is the user who added the line (a plain uuid, no FK).
 *  - Indexes cover the settlement's lines (org_id, settlement_id).
 *
 * Not expressible here:
 *  - The sign rule, the recovery cap, the source-exists validation
 *    and the DRAFT-only restriction are service-enforced.
 *  - Disabling the HR module never sets deleted_at.
 */
export const hrFinalSettlementLines = pgTable(
    "hr_final_settlement_lines",
    {
        id: pk(),
        orgId: orgRef(),
        settlementId: uuid("settlement_id").notNull(),
        kind: text("kind").notNull(),
        sourceType: text("source_type").notNull().default("MANUAL"),
        sourceId: uuid("source_id"),
        sourceData: jsonb("source_data"),
        label: text("label").notNull(),
        amountMinor: money("amount_minor"),
        balanceHalfUnits: integer("balance_half_units"),
        isPayable: boolean("is_payable").notNull().default(true),
        note: text("note"),
        sortOrder: integer("sort_order").notNull().default(0),
        createdBy: uuid("created_by").notNull(),
        ...timestamps(),
        ...softDelete(),
    },
    (t) => [
        unique("ux_hr_final_settlement_line_org_id").on(t.orgId, t.id),
        index("ix_hr_final_settlement_line_org_settlement").on(
            t.orgId,
            t.settlementId
        ),
        check(
            "ck_hr_final_settlement_line_kind",
            sql`${t.kind} IN (${kindList})`
        ),
        check(
            "ck_hr_final_settlement_line_source_type",
            sql`${t.sourceType} IN (${sourceTypeList})`
        ),
        check(
            "ck_hr_final_settlement_line_label_len",
            lengthBetween(t.label, 1, FINAL_SETTLEMENT_LINE_LABEL_MAX_LENGTH)
        ),
        check(
            "ck_hr_final_settlement_line_balance_half_units",
            sql`${t.balanceHalfUnits} IS NULL OR ${t.balanceHalfUnits} >= 0`
        ),
        check(
            "ck_hr_final_settlement_line_source_id",
            sql`(${t.sourceType} = 'MANUAL' AND ${t.sourceId} IS NULL) OR (${t.sourceType} <> 'MANUAL' AND ${t.sourceId} IS NOT NULL)`
        ),
        check(
            "ck_hr_final_settlement_line_note_len",
            lengthBetween(t.note, 0, FINAL_SETTLEMENT_NOTE_MAX_LENGTH)
        ),
        check(
            "ck_hr_final_settlement_line_sort_order",
            sql`${t.sortOrder} >= 0`
        ),
    ]
)
export type HrFinalSettlementLine = typeof hrFinalSettlementLines.$inferSelect
export type NewHrFinalSettlementLine =
    typeof hrFinalSettlementLines.$inferInsert
