import { relations } from "drizzle-orm"
import { hrApplicants } from "./hr-applicants.js"
import { hrApplications } from "./hr-applications.js"
import { hrAssetHandovers } from "./hr-asset-handovers.js"
import { hrChecklistInstanceItems } from "./hr-checklist-instance-items.js"
import { hrChecklistInstances } from "./hr-checklist-instances.js"
import { hrChecklistTemplateItems } from "./hr-checklist-template-items.js"
import { hrChecklistTemplates } from "./hr-checklist-templates.js"
import { hrCertificationReminders } from "./hr-certification-reminders.js"
import { hrCertifications } from "./hr-certifications.js"
import { hrCourses } from "./hr-courses.js"
import { hrEmployeeBankAccounts } from "./hr-employee-bank-accounts.js"
import { hrEmployeeContracts } from "./hr-employee-contracts.js"
import { hrEmployeeEmergencyContacts } from "./hr-employee-emergency-contacts.js"
import { hrEmployeeJobHistory } from "./hr-employee-job-history.js"
import { hrEmployees } from "./hr-employees.js"
import { hrEnrollments } from "./hr-enrollments.js"
import { hrExpenseClaimLines } from "./hr-expense-claim-lines.js"
import { hrExpenseClaims } from "./hr-expense-claims.js"
import { hrFeedbackRequests } from "./hr-feedback-requests.js"
import { hrFinalSettlementLines } from "./hr-final-settlement-lines.js"
import { hrFinalSettlements } from "./hr-final-settlements.js"
import { hrGoals } from "./hr-goals.js"
import { hrInterviewFeedback } from "./hr-interview-feedback.js"
import { hrInterviews } from "./hr-interviews.js"
import { hrJobOpenings } from "./hr-job-openings.js"
import { hrLoanInstallments } from "./hr-loan-installments.js"
import { hrLoans } from "./hr-loans.js"
import { hrOffers } from "./hr-offers.js"
import { hrReportSnapshotEntries } from "./hr-report-snapshot-entries.js"
import { hrReportSnapshots } from "./hr-report-snapshots.js"
import { hrReviewCycles } from "./hr-review-cycles.js"
import { hrReviewRevisions } from "./hr-review-revisions.js"
import { hrReviewTemplates } from "./hr-review-templates.js"
import { hrReviews } from "./hr-reviews.js"
import { hrTrainingSessions } from "./hr-training-sessions.js"

// hr_employees owns its four child tables. The children reference the
// employee through the composite key (org_id, employee_id) ->
// hr_employees (org_id, id), which is unique via
// ux_hr_employee_org_id. These are query-time relations only: there is
// intentionally NO database FK on any employee_id column — the links
// are soft references (D-EMP-1), validated by the service — and
// drizzle relations() never creates a FK. department_id / position_id /
// branch_id / manager_id / user_id / party_id are soft references too,
// so there is intentionally no relation to org-structure tables, users,
// or parties here.
export const hrEmployeesRelations = relations(hrEmployees, ({ many }) => ({
    contracts: many(hrEmployeeContracts),
    jobHistory: many(hrEmployeeJobHistory),
    emergencyContacts: many(hrEmployeeEmergencyContacts),
    bankAccounts: many(hrEmployeeBankAccounts),
}))

export const hrEmployeeContractsRelations = relations(
    hrEmployeeContracts,
    ({ one }) => ({
        employee: one(hrEmployees, {
            fields: [hrEmployeeContracts.orgId, hrEmployeeContracts.employeeId],
            references: [hrEmployees.orgId, hrEmployees.id],
        }),
    })
)

export const hrEmployeeJobHistoryRelations = relations(
    hrEmployeeJobHistory,
    ({ one }) => ({
        employee: one(hrEmployees, {
            fields: [hrEmployeeJobHistory.orgId, hrEmployeeJobHistory.employeeId],
            references: [hrEmployees.orgId, hrEmployees.id],
        }),
    })
)

export const hrEmployeeEmergencyContactsRelations = relations(
    hrEmployeeEmergencyContacts,
    ({ one }) => ({
        employee: one(hrEmployees, {
            fields: [
                hrEmployeeEmergencyContacts.orgId,
                hrEmployeeEmergencyContacts.employeeId,
            ],
            references: [hrEmployees.orgId, hrEmployees.id],
        }),
    })
)

export const hrEmployeeBankAccountsRelations = relations(
    hrEmployeeBankAccounts,
    ({ one }) => ({
        employee: one(hrEmployees, {
            fields: [
                hrEmployeeBankAccounts.orgId,
                hrEmployeeBankAccounts.employeeId,
            ],
            references: [hrEmployees.orgId, hrEmployees.id],
        }),
    })
)

// hr_expense_claims owns its lines, and hr_loans owns its installments.
// The children reference the parent through the composite key
// (org_id, parent_id) -> parent (org_id, id), which is unique via
// ux_hr_expense_claim_org_id / ux_hr_loan_org_id. These are
// query-time relations only: there is intentionally NO database FK on
// any claim_id / loan_id column — the links are soft references
// (D-EMP-1), validated by the service — and drizzle relations()
// never creates a FK.
export const hrExpenseClaimsRelations = relations(hrExpenseClaims, ({ many }) => ({
    lines: many(hrExpenseClaimLines),
}))

export const hrExpenseClaimLinesRelations = relations(
    hrExpenseClaimLines,
    ({ one }) => ({
        claim: one(hrExpenseClaims, {
            fields: [hrExpenseClaimLines.orgId, hrExpenseClaimLines.claimId],
            references: [hrExpenseClaims.orgId, hrExpenseClaims.id],
        }),
    })
)

export const hrLoansRelations = relations(hrLoans, ({ many }) => ({
    installments: many(hrLoanInstallments),
}))

export const hrLoanInstallmentsRelations = relations(
    hrLoanInstallments,
    ({ one }) => ({
        loan: one(hrLoans, {
            fields: [hrLoanInstallments.orgId, hrLoanInstallments.loanId],
            references: [hrLoans.orgId, hrLoans.id],
        }),
    })
)

// hr_job_openings owns its applications, hr_applicants owns theirs, and
// hr_applications owns its interviews and offers; hr_interviews owns its
// feedback. The children reference the parent through the composite key
// (org_id, parent_id) -> parent (org_id, id), which is unique via
// ux_hr_job_opening_org_id / ux_hr_applicant_org_id /
// ux_hr_application_org_id / ux_hr_interview_org_id. These are
// query-time relations only: there is intentionally NO database FK on
// any applicant_id / opening_id / application_id / interview_id column
// — the links are soft references (D-EMP-1), validated by the service
// — and drizzle relations() never creates a FK. position_id is a soft
// reference too, so there is intentionally no relation to org-structure
// tables here.
export const hrJobOpeningsRelations = relations(hrJobOpenings, ({ many }) => ({
    applications: many(hrApplications),
}))

export const hrApplicantsRelations = relations(hrApplicants, ({ many }) => ({
    applications: many(hrApplications),
}))

export const hrApplicationsRelations = relations(
    hrApplications,
    ({ one, many }) => ({
        applicant: one(hrApplicants, {
            fields: [hrApplications.orgId, hrApplications.applicantId],
            references: [hrApplicants.orgId, hrApplicants.id],
        }),
        opening: one(hrJobOpenings, {
            fields: [hrApplications.orgId, hrApplications.openingId],
            references: [hrJobOpenings.orgId, hrJobOpenings.id],
        }),
        interviews: many(hrInterviews),
        offers: many(hrOffers),
    })
)

export const hrInterviewsRelations = relations(
    hrInterviews,
    ({ one, many }) => ({
        application: one(hrApplications, {
            fields: [hrInterviews.orgId, hrInterviews.applicationId],
            references: [hrApplications.orgId, hrApplications.id],
        }),
        feedback: many(hrInterviewFeedback),
    })
)

export const hrInterviewFeedbackRelations = relations(
    hrInterviewFeedback,
    ({ one }) => ({
        interview: one(hrInterviews, {
            fields: [hrInterviewFeedback.orgId, hrInterviewFeedback.interviewId],
            references: [hrInterviews.orgId, hrInterviews.id],
        }),
    })
)

export const hrOffersRelations = relations(hrOffers, ({ one }) => ({
    application: one(hrApplications, {
        fields: [hrOffers.orgId, hrOffers.applicationId],
        references: [hrApplications.orgId, hrApplications.id],
    }),
}))

// hr_checklist_templates owns their items, hr_checklist_instances owns
// their items and asset handovers, and hr_final_settlements owns their
// lines. The children reference the parent through the composite key
// (org_id, parent_id) -> parent (org_id, id), which is unique via
// ux_hr_checklist_template_org_id / ux_hr_checklist_instance_org_id /
// ux_hr_final_settlement_org_id. These are query-time relations only:
// there is intentionally NO database FK on any template_id /
// instance_id / settlement_id column — the links are soft references
// (D-EMP-1), validated by the service — and drizzle relations()
// never creates a FK. employee_id / template_id / asset_id are soft
// references too, so there is intentionally no relation to employee,
// template or extras tables here.
export const hrChecklistTemplatesRelations = relations(
    hrChecklistTemplates,
    ({ many }) => ({
        items: many(hrChecklistTemplateItems),
    })
)

export const hrChecklistTemplateItemsRelations = relations(
    hrChecklistTemplateItems,
    ({ one }) => ({
        template: one(hrChecklistTemplates, {
            fields: [
                hrChecklistTemplateItems.orgId,
                hrChecklistTemplateItems.templateId,
            ],
            references: [hrChecklistTemplates.orgId, hrChecklistTemplates.id],
        }),
    })
)

export const hrChecklistInstancesRelations = relations(
    hrChecklistInstances,
    ({ many }) => ({
        items: many(hrChecklistInstanceItems),
        handovers: many(hrAssetHandovers),
    })
)

export const hrChecklistInstanceItemsRelations = relations(
    hrChecklistInstanceItems,
    ({ one }) => ({
        instance: one(hrChecklistInstances, {
            fields: [
                hrChecklistInstanceItems.orgId,
                hrChecklistInstanceItems.instanceId,
            ],
            references: [hrChecklistInstances.orgId, hrChecklistInstances.id],
        }),
    })
)

export const hrAssetHandoversRelations = relations(
    hrAssetHandovers,
    ({ one }) => ({
        instance: one(hrChecklistInstances, {
            fields: [hrAssetHandovers.orgId, hrAssetHandovers.instanceId],
            references: [hrChecklistInstances.orgId, hrChecklistInstances.id],
        }),
    })
)

export const hrFinalSettlementsRelations = relations(
    hrFinalSettlements,
    ({ many }) => ({
        lines: many(hrFinalSettlementLines),
    })
)

export const hrFinalSettlementLinesRelations = relations(
    hrFinalSettlementLines,
    ({ one }) => ({
        settlement: one(hrFinalSettlements, {
            fields: [
                hrFinalSettlementLines.orgId,
                hrFinalSettlementLines.settlementId,
            ],
            references: [hrFinalSettlements.orgId, hrFinalSettlements.id],
        }),
    })
)

// Performance (HR 10, #474): goals, review cycles, review templates,
// reviews, feedback requests and review revisions. Query-time relations
// only; there is intentionally no database FK on any cycle, template,
// review or employee id (soft refs, D-EMP-1, validated by the service),
// and no relation to employee or template tables.
export const hrGoalsRelations = relations(hrGoals, ({ one }) => ({
    cycle: one(hrReviewCycles, {
        fields: [hrGoals.orgId, hrGoals.cycleId],
        references: [hrReviewCycles.orgId, hrReviewCycles.id],
    }),
}))

export const hrReviewCyclesRelations = relations(
    hrReviewCycles,
    ({ many }) => ({
        goals: many(hrGoals),
        templates: many(hrReviewTemplates),
        reviews: many(hrReviews),
    })
)

export const hrReviewTemplatesRelations = relations(
    hrReviewTemplates,
    ({ one }) => ({
        cycle: one(hrReviewCycles, {
            fields: [hrReviewTemplates.orgId, hrReviewTemplates.cycleId],
            references: [hrReviewCycles.orgId, hrReviewCycles.id],
        }),
    })
)

export const hrReviewsRelations = relations(
    hrReviews,
    ({ many, one }) => ({
        cycle: one(hrReviewCycles, {
            fields: [hrReviews.orgId, hrReviews.cycleId],
            references: [hrReviewCycles.orgId, hrReviewCycles.id],
        }),
        template: one(hrReviewTemplates, {
            fields: [hrReviews.orgId, hrReviews.templateId],
            references: [hrReviewTemplates.orgId, hrReviewTemplates.id],
        }),
        feedbackRequests: many(hrFeedbackRequests),
        revisions: many(hrReviewRevisions),
    })
)

export const hrFeedbackRequestsRelations = relations(
    hrFeedbackRequests,
    ({ one }) => ({
        review: one(hrReviews, {
            fields: [hrFeedbackRequests.orgId, hrFeedbackRequests.reviewId],
            references: [hrReviews.orgId, hrReviews.id],
        }),
    })
)

export const hrReviewRevisionsRelations = relations(
    hrReviewRevisions,
    ({ one }) => ({
        review: one(hrReviews, {
            fields: [hrReviewRevisions.orgId, hrReviewRevisions.reviewId],
            references: [hrReviews.orgId, hrReviews.id],
        }),
    })
)

// Training and certifications (HR 11, #475): courses, sessions,
// enrollments, certifications and certification reminders.
// Query-time relations only; there is intentionally no database FK
// on any course, session, certification or employee id (soft refs,
// D-EMP-1, validated by the service), and no relation to the
// employee table.
export const hrCoursesRelations = relations(hrCourses, ({ many }) => ({
    sessions: many(hrTrainingSessions),
    certifications: many(hrCertifications),
}))

export const hrTrainingSessionsRelations = relations(
    hrTrainingSessions,
    ({ many, one }) => ({
        course: one(hrCourses, {
            fields: [hrTrainingSessions.orgId, hrTrainingSessions.courseId],
            references: [hrCourses.orgId, hrCourses.id],
        }),
        enrollments: many(hrEnrollments),
    })
)

export const hrEnrollmentsRelations = relations(
    hrEnrollments,
    ({ one }) => ({
        session: one(hrTrainingSessions, {
            fields: [hrEnrollments.orgId, hrEnrollments.sessionId],
            references: [hrTrainingSessions.orgId, hrTrainingSessions.id],
        }),
    })
)

export const hrCertificationsRelations = relations(
    hrCertifications,
    ({ many, one }) => ({
        course: one(hrCourses, {
            fields: [hrCertifications.orgId, hrCertifications.courseId],
            references: [hrCourses.orgId, hrCourses.id],
        }),
        reminders: many(hrCertificationReminders),
    })
)

export const hrCertificationRemindersRelations = relations(
    hrCertificationReminders,
    ({ one }) => ({
        certification: one(hrCertifications, {
            fields: [
                hrCertificationReminders.orgId,
                hrCertificationReminders.certificationId,
            ],
            references: [hrCertifications.orgId, hrCertifications.id],
        }),
    })
)

// HR reports (HR 14, #476): headcount snapshot versions and their
// entries. Query-time relations only; there is intentionally no
// database FK on snapshot, employee, department, branch or manager
// ids (soft refs, D-EMP-1, validated by the service at capture), and
// no relation to the employee or org-structure tables.
export const hrReportSnapshotsRelations = relations(
    hrReportSnapshots,
    ({ many }) => ({
        entries: many(hrReportSnapshotEntries),
    })
)

export const hrReportSnapshotEntriesRelations = relations(
    hrReportSnapshotEntries,
    ({ one }) => ({
        snapshot: one(hrReportSnapshots, {
            fields: [
                hrReportSnapshotEntries.orgId,
                hrReportSnapshotEntries.snapshotId,
            ],
            references: [hrReportSnapshots.orgId, hrReportSnapshots.id],
        }),
    })
)
