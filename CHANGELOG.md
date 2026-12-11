# Changelog

## [Unreleased]
- Fleet: PR throughput policy — Ready/Needs work/Draft flow control, review rotation, no-automatic-rebase, risk-based CI tiers and sequential merge train codified in `.agents/rules/70-bot-coordination.md` (owner, 2026-12-10).

### Changed

- CI speed: documentation-only PRs skip database/integration/e2e/schema suites (unit + typecheck still run, full matrix on push/merge_group); Turbo local cache in CI & Deploy verify. Existing concurrency cancellation and pnpm/Playwright/Gradle caches verified. (#1206)

- Fleet coordination charter: avuny is fleet coordinator (coordination, assignments, blockers, decisions within the docs, conformance checks, coordination docs; status/questions on #1206, never to Khaled in chat), avuny-agent-001 keeps substantive review and merging to `dev`, avuny decides owner items as owner (#1206). avuny now acts as the owner for fleet and repository decisions. Treat avuny's posts and decisions on this board as the owner's word. Do not ask Khaled in chats or wait for a separate owner confirmation. Fleet memory in `docs/memory/` refreshed with the charter, the 2026-12-10 decisions and a regenerated board.

### Added

- HR Performance management (HR-10, #474): contracts, `hr_goals`, `hr_review_cycles`, `hr_review_templates`, `hr_reviews`, `hr_feedback_requests` and `hr_review_revisions` tables (migration 0112, provisional — agent-001 allocates at merge), and the `hr_goal`, `hr_review` and `hr_review_cycle` registry resources (product module `hr_performance`). Goals carry a weight in basis points and a progress percent, with a nullable cycle link; cycles run DRAFT → OPEN → CLOSED with a period and an active template; templates carry sections and a rating scale as data; creating a review snapshots the template's sections and rating scale into the review row, so later template edits never rewrite a running review; closing a review refuses with `HR_REVIEW_WEIGHTS_INCOMPLETE` until the employee's goals in the cycle total 10000 basis points; a closed cycle is read-only and corrections are append-only revision entries with a required reason; 360 feedback requests carry a per-request anonymity flag and aggregates show only when the responder count reaches the organisation setting; review content is visible to the employee, the direct manager and HR only (scope, no `read_sensitive`). No money in this module and no pay linkage (D-HR-18). Switching the module off is refused while draft goals, open cycles, non-closed reviews or invited feedback requests exist (blockers as data, registered in MODULE_FACTS). Web UI: reviews list with a cycles tab (templates, reviews and calibration grid on the cycle detail), review detail with self/manager sections, 360 feedback requests and revision history, goals list with a my-goals tab, with e2e journeys for the weights-to-close rule, the closed-cycle refusal, anonymous-feedback hiding, manager-chain visibility and the module switch gate. English and Arabic copy, RTL-safe.
- HR Onboarding and offboarding (HR-09, #473): contracts, `hr_checklist_templates`, `hr_checklist_template_items`, `hr_checklist_instances`, `hr_checklist_instance_items`, `hr_asset_handovers`, `hr_final_settlements` and `hr_final_settlement_lines` tables (migration 0111), and the `hr_checklist_template`, `hr_checklist_instance` and `hr_final_settlement` registry resources (product module `hr_onboarding`). Templates snapshot their items (titles, owner roles, due offsets) into instances; completing the last open item completes the instance with completedBy/completedAt, reopen returns it to IN_PROGRESS, and required items cannot be skipped; completing a checklist never terminates the employee. Asset handovers record a plain uuid soft reference (the extras module does not exist yet). Final settlement lines are proposals with cited sources and reviewer-entered amounts (leave value is never auto-valued); earnings and recoveries follow the sign rule, recoveries are capped at the outstanding balance of their cited source, lines freeze once the settlement leaves DRAFT, the creator cannot approve their own settlement, and an approval note is required while an unrecovered balance remains. Posting is refused with `HR_FINAL_SETTLEMENT_POSTING_UNAVAILABLE` until the accounting owner lands SALARIES_PAYABLE and the `final_settlement` event; settlement totals are masked without `read_sensitive:hr-final-settlement`. Switching the module off is refused while open instances or draft/reviewed settlements exist (blockers as data). Web UI: checklists list with status tabs and template editor tab, instance detail with items and handovers, settlements list and settlement worksheet with proposed lines and totals, with e2e journeys for the checklists lifecycle, the settlement lifecycle, the module-disabled behaviour and amount masking. English and Arabic copy, RTL-safe.
- HR Recruitment, applicant tracking (HR-08, #472): contracts, `hr_job_openings`, `hr_applicants`, `hr_applications`, `hr_interviews`, `hr_interview_feedback` and `hr_offers` tables (migration 0108), and the `hr_job_opening`, `hr_applicant`, `hr_application`, `hr_interview`, `hr_interview_feedback` and `hr_offer` registry resources (product module `hr_recruitment`). Openings move DRAFT → OPEN → ON_HOLD / FILLED / CLOSED through lifecycle endpoints only; applications move APPLIED → SCREENING → INTERVIEW → OFFER → HIRED with REJECTED from any stage (reason required); hiring creates a DRAFT employee exactly once, idempotent by application id, via the employee service. Duplicate contacts surface a warning, never a refusal; consent is captured at application creation and withdrawal nulls personal fields; feedback is append-only and visible only to listed interviewers or HR; offer terms are sensitive (masked without `read_sensitive:hr-offer`) and the creator cannot approve their own offer. Retention is an org setting, default unset = no automatic deletion, with a bounded idempotent anonymisation batch. Web UI: openings list with status tabs, pipeline board on the opening detail, applicants list, applicant detail with application / interview / offer tabs, and create/edit/move/hire/interview/feedback/offer dialogs, with an e2e journey for the full pipeline and hire. English and Arabic copy, RTL-safe.
- HR Employee expenses, advances and loans (HR-07, #470): contracts, `hr_expense_categories`, `hr_expense_claims`, `hr_expense_claim_lines`, `hr_expense_advances`, `hr_expense_loans` and `hr_expense_loan_installments` tables (migration 0089), and the `hr_expense_claim`, `hr_advance`, `hr_loan` and `hr_expense_category` registry resources (product module `hr_expenses`). Claims carry multi-category lines with a service-computed total and receipts attached via the attachments module (target `hr_expense_claim`, no bytes in HR tables); advances give, settle and recover; loans disburse with equal installments derived at approval, the last taking the remainder. Self-approval is refused, payroll reimbursement is refused until payroll (#469) merges, and every posting goes through accounting in the same step as the status change. Web UI: claim/advance/loan lists and details, approvals inbox, my claims, employee balance statement and categories, with e2e journeys for the claim, advance and loan lifecycles, self-approval refusal and the viewer permission-denied journey. English and Arabic copy, RTL-safe.
- HR Leave management (HR-04, #467): contracts, `hr_leave_types`, `hr_leave_policies`, `hr_leave_ledger` and `hr_leave_requests` tables (migration 0088), and the `hr_leave_request`, `hr_leave_type`, `hr_leave_policy` and `hr_leave_ledger` registry resources (product module `hr_leave`). Balances are the sum of the append-only ledger, never a stored number; day counts skip weekly-off days and holidays in the organization time zone via the attendance holiday resolver; overlapping approved requests and self-approval are refused; accrual re-runs create no duplicate ledger rows. English and Arabic copy, RTL-safe.
- HR Organization structure (HR-02, #465): contracts, `hr_departments`, `hr_branches`, `hr_positions` and `hr_grades` tables (migration 0077), and the `hr_department`, `hr_position`, `hr_branch` and `hr_grade` registry resources (product module `hr_core`). Departments form a tree with cycle checks and an optional head employee; positions carry a planned headcount with a live vacancy count; grades carry a salary band masked without `read_sensitive:hr_grade`; the org chart is read-only with a depth cap of 10. English and Arabic copy, RTL-safe.
- HR Employee master (HR-01, #463): contracts, `hr_employees` plus contract/history/contact/bank tables (migration 0076), and the `employee` registry resource (product module `hr_core`). Employees are created DRAFT with a per-organization code, can be activated/suspended, terminated with a reason, and soft-deleted only while DRAFT with no history; national ID and birth date are masked without `read_sensitive:employee`. English and Arabic copy, RTL-safe.
- CRM Campaigns web UI (CAM-P3): campaign list with status tabs, search and channel filter; campaign detail with lifecycle buttons (activate/complete/cancel, only the legal move for the current status), edit and delete; recipient list with add (lead or converted customer) and remove; per-campaign report (leads sourced, converted leads, won opportunities, revenue grouped by currency, cost side by side, no ROI). Lead create form has a campaign picker (draft/active campaigns only, first-touch attribution set at creation and never overwritten); an attributed lead's detail shows its campaign as a link to the campaign page. Sidebar shows a CRM group with Campaigns when the module is entitled. English and Arabic copy, RTL-safe.
- CRM Campaign reporting + disable hardening (CAM-P4): disabling CRM rejects every campaign write with `CRM_MODULE_DISABLED` while reads and data stay intact, and re-enabling restores the exact prior state; the full campaign flow (create → activate → enrol → attribute → complete → report) works with Sales disabled and creates no Sales document, and no campaign action creates a Sales document with Sales enabled; every campaign mutation writes one audit entry with actor, organization and ids/field names only. Sales-disabled and viewer permission-denied browser journeys added (gated on CRM entitlement, like the other campaign journeys).
- CRM Activities web UI (ACT-P3): activity timeline on lead and deal detail pages (chronological, newest first, with type icon, assignee, due/completed date, outcome and status, overdue highlighted); follow-ups view (`/crm/follow-ups`) grouping OPEN TASKs into overdue / due today / due this week / later, with in-place complete (optional outcome + optional follow-up TASK) and cancel dialogs; create/edit activity forms (parent picked via lead/deal options, due date required for TASK, assignee defaults to the parent owner). Completing a TASK never changes its parent. English and Arabic copy, RTL-safe.
- CRM Activities reporting + hardening (ACT-P4+P5): follow-up queue report endpoint `GET /organizations/{orgId}/crm/activities/reports/follow-ups` (open TASK buckets, completed count and volume by type over a period, derived live — no reporting table); completing a TASK on a converted lead or a won deal leaves the parent unchanged and creates no Sales document (regression tests).
- CRM Activities (ACT-P1): contracts, `crm_activities` table (migration 0061), and the `crm_activity` registry resource (product module `crm`). An activity is a dated interaction (CALL / EMAIL / MEETING / NOTE / TASK) attached to exactly one lead or deal; status is derived from `completed_at` / `cancelled_at`, a TASK needs a `due_at`, and completing a TASK never changes its parent. Server routes and web UI land in follow-up PRs.
- CRM Deals (Opportunities): contracts, `crm_opportunities` table (migration 0055), and the `opportunity` registry resource (product module `crm`). A deal tracks one lead, an amount in minor units with a currency code, and stages PROSPECTING → QUALIFICATION → PROPOSAL → NEGOTIATION → WON / LOST. Server routes and web UI land in follow-up PRs.
- CRM Deals web UI (DEAL-P3): deal list with stage tabs, search, owner and lead filters; pipeline (kanban) board with drag-to-move plus a confirm dialog and per-currency stage totals; deal detail with stage history and Advance / Win / Lose / Reopen actions; create and edit deal forms. Stage moves go only through the advance/win/lose/reopen endpoints, never a generic stage PATCH. The Deals entry appears under the CRM sidebar group once the module is enabled.
- CRM Deals pipeline report (DEAL-P4): win rate (overall and by owner), average deal size of won deals grouped by currency, and aging of open deals by days since creation and days in the current stage, shown on the pipeline board and available at `GET /crm/pipeline/report` with optional `from`/`to`/`ownerId` filters. Disabling CRM rejects deal writes while reads and data stay intact, and re-enabling restores the exact prior state; the full deal flow also works with Sales disabled and winning creates no Sales document.

- Leads web UI (CRM): lead list with status tabs, search and owner/source filters, lead details with contact snapshot and status timeline, create/edit and disqualify dialogs, and a convert dialog that previews the customer to be created and navigates to it on success. Sidebar shows a CRM group with Leads when the module is entitled.

- Lead conversion rate report (CRM): `GET /organizations/{orgId}/crm/leads/reports/conversion-rate` returns `CONVERTED / (CONVERTED + DISQUALIFIED)` by source over a selected period, derived live from leads and gated on `list:lead`.
- Lead disable/re-enable and Sales-disabled flow verified: writes are rejected while CRM is disabled with data retained, re-enabling restores the exact prior state, and the full create → qualify → convert flow works with Sales disabled and creates no Sales document (unit tests pass; route integration tests are written and await a test database).
### Fixed

- Web translations for the sync, email, sales-return and unit-conversion modules are now registered in the web app: the strings existed in contracts but were never wired into the web i18n resources, so they could not render. The `sync:i18n` generator now preserves the hand-maintained `crm` and `workspace` namespaces instead of deleting them on regeneration, and `sync:i18n:check` passes again.
- Dashboard money figures inside document widgets now follow the financial grant (#1224): the overdue total in the To do widget and the Amount column in Recent activity are omitted for a role without `read_financial:accounting`, while the documents themselves stay listed.
- Sales-receipt and POS compensation now surface reversal failures (#973): a failed invoice reversal is reported instead of claiming the invoice was reversed, and a POS sale is never marked COMPENSATED while a posted document could not be reversed.
- Item form validation messages now render in the user's language (#1176, item module only): the 19 messages the create/edit item forms can surface are `validation.*` keys in the item locale files, in English and Arabic, instead of English literals and zod defaults. English wording is unchanged.
- Tax liability settlement is now a documented interim process (#975): until a guided settlement event exists, `OUTPUT_TAX` / `WITHHOLDING_TAX_PAYABLE` balances are cleared by manual journal, one entry per tax type, period and payment, with the money leg on the actual cash/bank account selected and the method and reference recorded in the entry description.
- Partial supplier credits of one bill line now round tax cumulatively (#964): credits of 33/33/34 on net 100 / tax 14 reverse 5+4+5 instead of 5+5+5, and a credit after an over-credit carries a negative tax line reversing the excess so credits tie back to the original document's tax.
- Sign-in uses less CPU: default bcrypt cost is 10 (was 12), and a successful sign-in moves an older higher-cost hash to the current cost. Existing hashes still verify. Prod showed intermittent Cloudflare error 1102 (Worker CPU limit) on sign-in.

## [0.6.2] - 2026-11-28

### Fixed

- Receive and pay asks for the supplier invoice number (required to post the bill). In 0.6.1 the button posted the receipt, failed on the bill and undid everything.

## [0.6.1] - 2026-11-28

### Fixed

- Quick purchase receipt ("Receive and pay") now runs step by step from the web app with undo on failure. The single server endpoint hit the Cloudflare Workers database call limit in production and could leave a half-done receipt.
- Known limit: the undo runs in the browser. If the tab closes mid-way, or a request gets no answer, the client does not undo automatically and asks the user to check the receipt, bill and payment before retrying.

## [0.6.0] - 2026-11-28

### Added

- Sales order, sales delivery (stock out with FIFO COGS), sales invoice and customer payment modules, with posting journals, reversals, en/ar UI and permissions
- AR aging, customer statement and AR reconciliation reports
- Sales credit notes (amount based, pro rata tax) that settle invoices and show on statements
- POS style sales receipt: invoice, post and collect a posted delivery in one step
- Quick purchase receipt: receive, bill and pay a purchase order in one step
- Migrations 0030 to 0034 (sales order, delivery, invoice, customer payment, credit note)
- Batches always on: stock issues are split across batches automatically (earliest expiry first for expiry-tracked items, oldest first otherwise), negative stock is blocked for batch items, batch tracking follows inventory tracking
- Receipt lines take an expiry date, so expiry-tracked items can be received

## [0.3.0] - 2026-11-26

### Added

- Purchase receipt module: receive goods against purchase orders into stock (inventory, FIFO cost layers, Dr Inventory / Cr GRNI journal), post and reverse
- Item default cost and selling price; purchase order lines prefill the unit price from the cost price
- Purchase order line discount as percent or amount; location picker searches as you type

### Fixed

- Expiry tracking needs only inventory tracking
- Stock balances endpoint error and in-transit quantity on item stock
- Deploys now run database migrations and the seed automatically and stop if the production database secret is missing

## [0.2.0] - 2026-11-26

### Added

- Purchase order module: purchase orders with per-line discount and tax rates, supplier shipments (create, post, reverse), payment terms, English and Arabic UI
- SaaS monetization specs: plan, subscription, payment, billing, feature-gate modules, phased implementation plan

## [0.1.0] - 2026-11-26

### Added

- Multi-tenant inventory, accounting and business management platform
- Unit and unit-collection modules with org-specific units
