import { sql } from "drizzle-orm"
import {
    check,
    foreignKey,
    index,
    pgTable,
    text,
    unique,
    uuid,
} from "drizzle-orm/pg-core"
import {
    ACTIVITY_BODY_MAX_LENGTH,
    ACTIVITY_OUTCOME_MAX_LENGTH,
    ACTIVITY_TITLE_MAX_LENGTH,
    ACTIVITY_TITLE_MIN_LENGTH,
    ACTIVITY_TYPES,
} from "@avuny/contracts/activity"
import {
    lengthBetween,
    pk,
    softDelete,
    timestamps,
    timestamptz,
} from "../_helpers.js"
import { orgRef } from "../organization/organizations.js"
import { users } from "../user/users.js"
import { crmLeads } from "./crm-leads.js"
import { crmOpportunities } from "./crm-opportunities.js"

const typeList = sql.raw(
    ACTIVITY_TYPES.map((s) => `'${s}'`).join(", ")
)

/**
 * CRM_ACTIVITIES: a dated interaction or follow-up attached to exactly
 * one Lead or one Opportunity.
 *
 * Flow: Created from a lead/deal detail page (parent fixed) or the
 * follow-ups view (parent picked). CALL / EMAIL / MEETING / NOTE record
 * what already happened and are created COMPLETED (completed_at =
 * created_at, ACT-D1). TASK is a follow-up: required due_at, one
 * assignee, OPEN until completed or cancelled through the lifecycle
 * endpoints. Completing a TASK MAY create exactly one next TASK in the
 * same call, linked by follow_up_activity_id. Completing, creating or
 * cancelling a TASK NEVER changes the parent Lead's status or the parent
 * Opportunity's stage (ACT-R3). Never hard-deleted (soft delete).
 *
 * Integrity:
 *  - (org_id, lead_id) / (org_id, opportunity_id) are composite FKs into
 *    crm_leads / crm_opportunities (org_id, id), so an Activity can never
 *    reference another organization's parent. Exactly one parent is
 *    enforced by ck_crm_activity_one_parent (ACT-R2).
 *  - follow_up_activity_id is a composite self-FK (org_id,
 *    follow_up_activity_id) -> (org_id, id); a follow-up shares the
 *    source activity's organization (ACT-R9, same parent + TASK type are
 *    service-enforced).
 *  - assignee_id / created_by reference the global users table
 *    (restrict); membership in the organization is enforced by the
 *    service, not by this FK.
 *  - Status is DERIVED from completed_at / cancelled_at (ACT-D1): there
 *    is no stored status column. ck_crm_activity_completion_exclusive
 *    keeps them mutually exclusive.
 *  - type is text + CHECK built from the contracts constants (SPEC §5.2),
 *    not a pgEnum.
 *  - Indexes cover the list filters and the follow-up queue:
 *    (org_id, lead_id), (org_id, opportunity_id),
 *    (org_id, type, due_at), (org_id, assignee_id, due_at).
 *
 * Not expressible here:
 *  - The parent must exist, not be soft-deleted, and belong to the same
 *    organization; a missing / other-org parent is a service error
 *    (CRM_LEAD_NOT_FOUND / CRM_OPPORTUNITY_NOT_FOUND, ACT-R2).
 *  - TASK requires due_at at the service layer too (ACT-R7); the DB
 *    CHECK is the backstop.
 *  - A follow-up must share the source activity's parent and be of type
 *    TASK (ACT-R9); the service enforces it.
 *  - Status changes only through complete / cancel (ACT-R4); the generic
 *    PATCH rejects status fields.
 *  - Disabling the CRM module never sets deleted_at (ACT-R5).
 */
export const crmActivities = pgTable(
    "crm_activities",
    {
        id: pk(),
        orgId: orgRef(),
        leadId: uuid("lead_id"),
        opportunityId: uuid("opportunity_id"),
        type: text("type").notNull(),
        title: text("title").notNull(),
        body: text("body"),
        dueAt: timestamptz("due_at"),
        completedAt: timestamptz("completed_at"),
        cancelledAt: timestamptz("cancelled_at"),
        outcome: text("outcome"),
        assigneeId: uuid("assignee_id")
            .notNull()
            .references(() => users.id, { onDelete: "restrict" }),
        followUpActivityId: uuid("follow_up_activity_id"),
        createdBy: uuid("created_by")
            .notNull()
            .references(() => users.id, { onDelete: "restrict" }),
        ...timestamps(),
        ...softDelete(),
    },
    (t) => [
        unique("ux_crm_activity_org_id").on(t.orgId, t.id),
        foreignKey({
            name: "fk_crm_activity_lead",
            columns: [t.orgId, t.leadId],
            foreignColumns: [crmLeads.orgId, crmLeads.id],
        }).onDelete("restrict"),
        foreignKey({
            name: "fk_crm_activity_opportunity",
            columns: [t.orgId, t.opportunityId],
            foreignColumns: [crmOpportunities.orgId, crmOpportunities.id],
        }).onDelete("restrict"),
        foreignKey({
            name: "fk_crm_activity_follow_up",
            columns: [t.orgId, t.followUpActivityId],
            foreignColumns: [t.orgId, t.id],
        }).onDelete("restrict"),
        index("ix_crm_activity_org_lead").on(t.orgId, t.leadId),
        index("ix_crm_activity_org_opportunity").on(
            t.orgId,
            t.opportunityId
        ),
        index("ix_crm_activity_org_type_due").on(
            t.orgId,
            t.type,
            t.dueAt
        ),
        index("ix_crm_activity_org_assignee_due").on(
            t.orgId,
            t.assigneeId,
            t.dueAt
        ),
        check(
            "ck_crm_activity_type",
            sql`${t.type} IN (${typeList})`
        ),
        check(
            "ck_crm_activity_one_parent",
            sql`(${t.leadId} IS NULL) <> (${t.opportunityId} IS NULL)`
        ),
        check(
            "ck_crm_activity_task_due",
            sql`${t.type} <> 'TASK' OR ${t.dueAt} IS NOT NULL`
        ),
        check(
            "ck_crm_activity_completion_exclusive",
            sql`${t.completedAt} IS NULL OR ${t.cancelledAt} IS NULL`
        ),
        check(
            "ck_crm_activity_title_len",
            lengthBetween(
                t.title,
                ACTIVITY_TITLE_MIN_LENGTH,
                ACTIVITY_TITLE_MAX_LENGTH
            )
        ),
        check(
            "ck_crm_activity_body_len",
            lengthBetween(t.body, 1, ACTIVITY_BODY_MAX_LENGTH)
        ),
        check(
            "ck_crm_activity_outcome_len",
            lengthBetween(t.outcome, 1, ACTIVITY_OUTCOME_MAX_LENGTH)
        ),
    ]
)
export type CrmActivity = typeof crmActivities.$inferSelect
export type NewCrmActivity = typeof crmActivities.$inferInsert
