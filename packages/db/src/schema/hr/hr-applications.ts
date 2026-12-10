import { sql } from "drizzle-orm"
import { check, index, pgTable, text, unique, uuid } from "drizzle-orm/pg-core"
import {
    APPLICATION_REJECTION_REASON_MAX_LENGTH,
    APPLICATION_STAGES,
} from "@avuny/contracts/recruitment"
import { lengthBetween, pk, softDelete, timestamps } from "../_helpers.js"
import { orgRef } from "../organization/organizations.js"

const stageList = sql.raw(
    APPLICATION_STAGES.map((s) => `'${s}'`).join(", ")
)

/**
 * HR_APPLICATIONS: one record per application of an applicant to a job
 * opening (HR 08, #472).
 *
 * Flow: Created APPLIED from the application form (or API) with
 * consent captured (D-REC-12). The stage moves only through `move`
 * (D-REC-7): APPLIED -> SCREENING -> INTERVIEW -> OFFER -> HIRED,
 * REJECTED from any stage and terminal, with a reason required
 * (service + CHECK below). Hire goes through `hire` (D-REC-8): the
 * application moves to HIRED and a DRAFT employee is created exactly
 * once, idempotent by application id, via the employee service;
 * employee_id is set on success. Never hard-deleted in normal flows
 * (soft delete); delete is refused once the application is HIRED.
 *
 * Integrity:
 *  - ux_hr_application_org_id (org_id, id) is the composite FK target
 *    for future HR children of an application row.
 *  - applicant_id, opening_id and employee_id are SOFT references:
 *    plain uuids with NO foreign key (D-REC-1). The owning service
 *    validates that the applicant and the opening exist in the same
 *    organization at creation.
 *  - stage is text + a CHECK built from the contracts constants
 *    (SPEC §3), not a pgEnum.
 *  - created_by is the user who created the application (a plain
 *    uuid, no FK).
 *  - Indexes cover the opening pipeline (org_id, opening_id), the
 *    applicant's applications (org_id, applicant_id), the stage
 *    filter (org_id, stage) and the list ordering
 *    (org_id, created_at).
 *
 * Not expressible here:
 *  - The stage transitions, the second-active-application refusal
 *    (HR_APPLICATION_DUPLICATE, 409) and the hire idempotency are
 *    service-enforced. No DB unique on (applicant_id, opening_id):
 *    the service refuses a second ACTIVE application for the same
 *    pair (D-REC-20).
 *  - Disabling the HR module never sets deleted_at.
 */
export const hrApplications = pgTable(
    "hr_applications",
    {
        id: pk(),
        orgId: orgRef(),
        applicantId: uuid("applicant_id").notNull(),
        openingId: uuid("opening_id").notNull(),
        stage: text("stage").notNull().default("APPLIED"),
        rejectionReason: text("rejection_reason"),
        employeeId: uuid("employee_id"),
        createdBy: uuid("created_by").notNull(),
        ...timestamps(),
        ...softDelete(),
    },
    (t) => [
        unique("ux_hr_application_org_id").on(t.orgId, t.id),
        index("ix_hr_application_org_opening").on(t.orgId, t.openingId),
        index("ix_hr_application_org_applicant").on(t.orgId, t.applicantId),
        index("ix_hr_application_org_stage").on(t.orgId, t.stage),
        index("ix_hr_application_org_created").on(t.orgId, t.createdAt),
        check(
            "ck_hr_application_stage",
            sql`${t.stage} IN (${stageList})`
        ),
        check(
            "ck_hr_application_rejection_reason_required",
            sql`${t.stage} <> 'REJECTED' OR ${t.rejectionReason} IS NOT NULL`
        ),
        check(
            "ck_hr_application_rejection_reason_len",
            lengthBetween(
                t.rejectionReason,
                0,
                APPLICATION_REJECTION_REASON_MAX_LENGTH
            )
        ),
    ]
)
export type HrApplication = typeof hrApplications.$inferSelect
export type NewHrApplication = typeof hrApplications.$inferInsert
