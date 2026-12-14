import { sql } from "drizzle-orm"
import {
    check,
    date,
    index,
    numeric,
    pgTable,
    text,
    unique,
    uuid,
} from "drizzle-orm/pg-core"
import {
    LEAVE_CONTRACT_TYPE_MAX_LENGTH,
    LEAVE_DAYS_MIN,
} from "@avuny/contracts/leave"
import { lengthBetween, pk, softDelete, timestamps } from "../_helpers.js"
import { orgRef } from "../organization/organizations.js"

/**
 * HR_LEAVE_POLICIES: one record per entitlement rule of the
 * organization (HR 04, #467).
 *
 * Flow: Created from the Leave policies page (or API) for one leave
 * type, effective from a date; effective_to null means the policy is
 * open-ended. A change never rewrites history — it ends the old
 * policy and adds a new row. Never hard-deleted in normal flows
 * (soft delete).
 *
 * Integrity:
 *  - ux_hr_leave_policy_org_id (org_id, id) is the composite FK
 *    target for future HR children of a policy row.
 *  - leave_type_id is a SOFT reference to hr_leave_types.id: a
 *    plain uuid with NO foreign key. The owning service validates
 *    that the type exists in the same organization (D-EMP-1).
 *  - grade_id / branch_id are SOFT references to hr_grades.id /
 *    hr_branches.id: plain uuids with NO foreign key (D-EMP-1).
 *    Null on a scope column means the policy applies to every grade
 *    / branch; a row with all three scope columns null is the
 *    organization-wide default entitlement for the type.
 *  - contract_type is free text, null means every contract type;
 *    its value space is defined by the employee contracts module.
 *  - entitlement_days is stored as numeric(10, 2) — exact decimal,
 *    never a float — and Drizzle returns it as a string, so the
 *    server mapper converts it to integer half-day units (contracts
 *    DTOs are half-units: days = halfUnits / 2, exact at 2dp). It is
 *    RULE DATA, not a constant (H9): no statutory figure appears
 *    here. Entitlement figures stay DRAFT data until an accountant
 *    verifies them and Khaled approves (D-HR-8). Policies have no
 *    status column and no accrual-per-month or carry-over columns:
 *    carry-over lives on the leave type (contracts), and there is no
 *    monthly accrual rate in v1 (see the PR body open question).
 *  - effective_from / effective_to are business-day dates
 *    (YYYY-MM-DD, H3: dates use the organization time zone, never
 *    UTC). effective_to on or after effective_from is enforced by
 *    the CHECK below.
 *  - Indexes cover the policy-in-force lookup (org_id,
 *    leave_type_id, effective_from), the type's policies (org_id,
 *    leave_type_id) and the list ordering (org_id, created_at).
 *
 * Not expressible here:
 *  - Overlapping policies for one leave type and scope are refused
 *    with HR_LEAVE_POLICY_OVERLAP, 409 (service rule).
 *  - Which policy wins when several scopes match one employee is
 *    decided by the service (most specific scope first).
 *  - Disabling the HR module never sets deleted_at.
 */
export const hrLeavePolicies = pgTable(
    "hr_leave_policies",
    {
        id: pk(),
        orgId: orgRef(),
        leaveTypeId: uuid("leave_type_id").notNull(),
        gradeId: uuid("grade_id"),
        branchId: uuid("branch_id"),
        contractType: text("contract_type"),
        entitlementDays: numeric("entitlement_days", {
            precision: 10,
            scale: 2,
        }).notNull(),
        effectiveFrom: date("effective_from").notNull(),
        effectiveTo: date("effective_to"),
        ...timestamps(),
        ...softDelete(),
    },
    (t) => [
        unique("ux_hr_leave_policy_org_id").on(t.orgId, t.id),
        index("ix_hr_leave_policy_org_leave_type").on(
            t.orgId,
            t.leaveTypeId
        ),
        index("ix_hr_leave_policy_org_leave_type_effective").on(
            t.orgId,
            t.leaveTypeId,
            t.effectiveFrom
        ),
        index("ix_hr_leave_policy_org_created").on(t.orgId, t.createdAt),
        check(
            "ck_hr_leave_policy_entitlement_days",
            sql`${t.entitlementDays} >= ${sql.raw(String(LEAVE_DAYS_MIN))}`
        ),
        check(
            "ck_hr_leave_policy_contract_type_len",
            lengthBetween(
                t.contractType,
                1,
                LEAVE_CONTRACT_TYPE_MAX_LENGTH
            )
        ),
        check(
            "ck_hr_leave_policy_dates_order",
            sql`${t.effectiveTo} IS NULL OR ${t.effectiveTo} >= ${t.effectiveFrom}`
        ),
    ]
)
export type HrLeavePolicy = typeof hrLeavePolicies.$inferSelect
export type NewHrLeavePolicy = typeof hrLeavePolicies.$inferInsert
