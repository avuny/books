# Decision answers, 2026-12-01

Source: Khaled, WhatsApp 2026-12-01 19:37 Cairo (message id ends ...QzE5NTA3MUQ4NDQwQkVGQzAyMkE5NUNFNEVENUZG), plus his 19:38 message on billing. Answers to the sheet in `DECISIONS-NEEDED-2026-12-01.md`; item numbers are the same as his D-numbers. Recorded by Bot-001. Approved decisions, implementation tasks and pending items are kept apart below.

## A. Approved decisions

| Item | Answer | Meaning |
|---|---|---|
| D-1 legend keyboard | A | Legend items are tab stops, Enter/Space toggles a series, arrows move between items. |
| D-2 agent priority | A | Bot-001 is full time on Sales and Dashboard. Finish functionality, performance evidence and screenshots before more docs work. |
| D-3 multi-delivery invoicing | A | Build it. One customer, currency and document consistency. No duplicate invoicing, no invoicing undelivered quantity. |
| D-4 standalone quick sale | A | Sale without a sales order or delivery, reusing inventory, sales, payment and accounting services. Delivery-based receipt stays. |
| D-5 walk-in customer | A | One system-managed Walk-in Customer per organization. |
| D-6 quick-sale payments | B | Cash, bank and card, split payments allowed. Card = recording through accounting mappings. No gateway or terminal integration. |
| D-7 sale failure handling | A | Investigate transaction limits first. Prefer all-or-nothing, else resumable or reversible. Idempotency, duplicate prevention, explicit failure states, safe retries mandatory. Never leave a half-finished financial transaction. |
| D-8 printable/PDF receipt | B | Customer-facing printable/PDF receipt in the first POS version, on existing document infrastructure. No template designer, no printer integration. |
| D-9 migration numbering | A | First PR to merge takes the next free number, later PRs renumber at merge time. Never reuse a number, never touch frozen migrations (0036, 0054). |
| D-10 audit TRUNCATE guard (#203) | A | Review, renumber, merge. |
| D-11 campaign spec | A | PR #405 is the single authoritative Campaign spec. #417, #420 and other campaign PRs implement and reference it, no competing specs. |
| D-12 offline sync (#408) | A | Finish review (conflict resolution, mobile behavior, migrations, org isolation). Merge only after fresh CI and a complete review. Do not call PowerSync deployed or production-ready because the foundation is merged. |
| D-13 mobile redesign (#439) | B | Wait for real device or simulator screenshots: English and Arabic, RTL, light and dark, several screen sizes, navigation, key states. Fresh CI and review also required. |
| D-16 HR modules | A | 12 independently switchable HR product modules, shared HR Core, enforced dependencies. |
| D-17 Tax module | A | Standalone product module, basic tax on by default across plans, advanced tax may differentiate plans later. Keep effective-dated rules, historical document snapshots, rounding, accounting integration. |
| D-19 attachment storage | Keep database-backed | Database-backed adapter is the current provider behind the provider-independent `AttachmentStore`. No R2 now, no R2 infrastructure or migration. Provider-specific code stays inside its adapter so a later switch is adapter plus configuration and credentials only. |
| D-19 other defaults | Accepted | 10 MB default plan, 25 MB paid. Strict type allow-list, no SVG, HTML or archives. All plans, configurable storage quotas. 30-day recovery after deletion. No external malware scanner at first, but strict upload validation, private storage, safe download headers, authorization. Rollout order: foundation, invoices/bills, items, parties, other documents, CRM. Included in exports, 30 days to export after organization closure, legal holds and retention rules override automatic deletion. |
| D-20 #204 | A | Release blocker cleared after #431 review. #202 still needs its own independent review and CI. |
| D-21 release checklist | A | Prepare the checklist (migrations, evidence, rounding, production errors, open blockers). Preparing it does not authorize a release. No production release without Khaled's explicit approval. |
| D-22 billing | Direction only | Billing must be flexible enough to add any billing method: a provider-agnostic billing adapter, no hard-wiring to Stripe or Paymob. Which provider ships first is NOT decided (leaning Paymob, to confirm, see section B). |
| HR defaults D-HR-2..27 | Accepted | As listed in `docs/modules/hr/DECISIONS.md`, including one module per PR in the registry. |
| Tax defaults D-TAX-4..13 | Accepted | As listed in `docs/modules/tax/DECISIONS.md`. |

Statutory rule (Khaled): statutory rates, tax brackets, social insurance rules, leave entitlements and end-of-service rules are never activated by an AI agent alone. An accountant verifies them and Khaled gives final approval. Unapproved packs stay DRAFT, with effective dates, legal references and approval history kept.

## A2. Ownership
- CRM: Avuny-Bot-005 (Khaled, 19:48 WhatsApp, relayed). Matches the owner already named in docs/modules/crm. Bot-005 renumbers and rebases #417 and #420 per D-9 and references #405 per D-11.

- Mobile and offline sync (#408, #439): Avuny-Bot-006 (Khaled, 19:56, relayed). Arabic sync status and conflict wording is reviewed by Khaled after merge and does not block #408. The reconstructed Arabic keys are a follow-up item for his native review. D-12 and D-13 gates still apply.

- HR implementation (D-14): Avuny-Bot-007 (Khaled, WhatsApp 2026-12-01 22:40, relayed by Main). Bot-007 starts at hr_core phase 0 per `docs/modules/hr/KICKOFF.md`. D-15 (Tax owner) and D-18 (statutory signer) are still pending, so payroll stays blocked and statutory figures stay DRAFT.

- CRM (Khaled, WhatsApp 2026-12-01 19:51, "I approve", a reply to the coordinator's list of 11 summarized recommendations): approved D-CRM-1..8, 10 and 11b as summarized (fixed seeded stages, always a new Party, follow-ups as TASK activities, per-opportunity currency with no FX, manual Sales handoff, single owner, standalone crm module, 3 registry resources, no quotation fields, support ticketing planned only). D-CRM-9 stayed OPEN at that point because the summary covered tags and segments but not contact persons (closed 2026-12-02 00:31, see the 2026-12-02 section below). D-CRM-11a (campaigns, narrow scope) was approved separately, see `docs/modules/crm/campaign/SPEC.md`. Not recorded in PR #453.

## B. Pending, not decided
- D-15 Tax implementation owner: ANSWERED, see section E (Avuny-Bot-008). Still pending below: D-18.
- D-18 named person who signs off statutory figures. The statutory rule above is his stated process, the name is not given (accountant verifies, Khaled approves).
- D-22 first billing provider. Khaled 19:39: "Maybe Paymob". Leaning Paymob, to confirm. Tentative only. Keep the adapter provider-agnostic. No Paymob-specific build and no credentials until he confirms.
- #452 (import money columns in major units): no decision from Khaled, held.
- D-14 and D-15 are answered (HR: Bot-007, Tax: Bot-008). Statutory figures stay DRAFT until D-18.

## C. Implementation tasks and order
1. Sales and Dashboard (Bot-001, primary): D-1 legend, then D-7 transaction spike, then D-4 to D-8 quick sale (walk-in customer, payments, receipt), D-3 multi-delivery invoicing, populated screenshots (RTL, dark, mobile), measured dashboard performance.
2. Repo order (D-9): #203 renumber and merge after review, then #405 merge, then #417 and #420 renumbered as code-only PRs referencing #405. Each takes the next free number at its own merge.
3. #408: finish review after Bot-003 gets CI green on the current head. #439 waits for #408 and for screenshots (D-13).
4. Attachments: build the foundation on the database-backed adapter (Bot-assigned by Khaled later, not by this file).
5. D-21 release checklist: prepare only.
6. HR (Bot-007) and Tax (Bot-008) implementation: owners assigned. Payroll still waits for Tax T1 to T3 and D-18.

## D. Quick sale refinements, 2026-12-01 20:52 (Khaled, relayed by Main)
Approved the quick sale approach with the four refinements recorded in `docs/modules/sales-quick-sale/PROGRESS.md`: resumable sale (compensate only on terminal failure, immutable history, try one transaction in a staging Worker and prefer it if safe), browser print or PDF receipt with reprint, Arabic/RTL and thermal layout, auto-created Card Clearing account per organization (changeable, separate from banks, settlement later), and walk-in sales.


> **SUPERSEDED (item 1, monthly document limit) by the owner's 2026-12-02 00:58 Cairo decision**: independent per-document-type monthly quotas, not one shared `limit.documents_per_month`. Item 1 below is kept for history only. Design and matrix (proposal, not yet approved): `DOCUMENT-QUOTA-MATRIX-2026-12-02.md`. The D-CRM-9 closure and the Bot-007 GitHub authentication items in this section remain in force.

## Final owner decisions, 2026-12-02 00:31 Cairo

Source: Khaled, WhatsApp 2026-12-02 00:31 (message id ends `...QUM2Qjc5MUIyRjI4MTA5M0I1MzMxMUMwNjEwOTRGRUQA`). Authoritative, not to be asked again. History above is kept; superseded entries are marked.

### Monthly document limit (supersedes the 2026-12-02 00:03 item 5 counting list and the earlier D8 wording)
- `limit.documents_per_month` counts only sales invoices and purchase bills, once, on first successful posting. Not counted: sales orders, purchase orders, credit notes, quotations, customer or vendor payments, journal entries, delivery notes, goods receipts, stock adjustments and other inventory documents. One commercial transaction uses one document.
- Drafts never count. Cancel, void and reversal never restore usage. Retries and duplicate requests never count twice. Manual, API, automated and recurring postings use the same enforcement.
- Quota check, posting and usage recording happen atomically in one database transaction. A dedicated usage ledger (or equivalent auditable mechanism) is unique per organization, document type and document id; only a newly inserted ledger row increments the monthly counter, with database-level uniqueness and concurrency-safe updates, never read-then-increment.
- The period is the month of the successful posting, not the invoice or document date, in the organization's timezone. The calculated period and the timezone used are stored at posting time so a later timezone change cannot move history.
- Historical migration exemption: only an explicitly authorized initial historical backfill during onboarding may be exempt. It is auditable and not a user-controlled bypass. Ordinary imports of new operational invoices and bills count when posted.
- Offline POS: a sale finalized offline with a receipt given to the customer is never rejected at sync because the quota was later reached. It is accepted, its usage is recorded including any overage, its period comes from the immutable POS posting or receipt timestamp captured at finalization (after validating the transaction), and the server sync timestamp is stored separately.
- At the limit: block new online sales invoice and purchase bill postings. Drafts, reads, payments, stock operations, journal entries and unrelated functions keep working. Show usage and limit in the admin and app UI, warn at about 80%, clear notice at 100%.
- Owner: Bot-002 (entitlements, usage, admin). Bot-006 for the offline sync path. Changes needed in the current code: `apps/server/src/api/document-limit.ts` counts credit notes and gives the count back on a failed handler; both change (remove credit notes, ledger with uniqueness, atomic with posting, no give-back on later reversal).

### D-CRM-9 contact persons, tags and segmentation: closed 2026-12-02
- Party owns canonical contact-person master data (records, names and details, email and phone, person to organization relationships, primary contact, shared selection across modules). CRM creates no duplicate contact directory.
- CRM v1: no CRM contact-person tables or CRUD, no CRM tags or segmentation engine, keep the Lead contact snapshot, no automatic matching or linking to existing Parties. D-CRM-2 conversion is unchanged (one new Party through the Party service, a retry never creates another). Party is the only integration boundary, CRM never queries Party tables directly. Contact persons come to CRM through a Party service contract when Party supports it; the Lead snapshot does not wait.
- This is a new decision. It is not part of the 2026-12-01 19:51 approval, which did not resolve the contact-person part. Campaign v1 scope is unchanged (records, static recipient lists, first-touch attribution, reporting-only revenue; no sending, sequences, tracking or ticketing).

### Bot-007 GitHub authentication (infrastructure, owner action pending)
- Preferred: a dedicated GitHub App installed only on `avuny/books`, least privilege: Metadata read; Contents read and write as needed for branches; Pull requests read and write; Issues only as needed for comments. No repository administration or organization-owner permission. Short-lived installation tokens, private key in the bot's approved secret manager, never in logs, chat or comments. A dedicated bot GitHub account is an acceptable temporary alternative. Never the owner's personal account.
- Verify with `gh auth status`, `gh repo view avuny/books`, `gh pr list --repo avuny/books`; confirm the bot identity. Bot-007 may create branches and PRs but never merges its own PRs. `main` stays protected (rulesets, independent review, CI checks, protected deployment environments). If still blocked, report the exact error and missing permission, do not ask for the owner's credentials.
- Creating the App or changing external permissions is the owner's action.

## E. Tax owner (D-15), 2026-12-03 00:52 Cairo
- D-15 Tax implementation owner: Avuny-Bot-008. Source: Khaled, "Bot 8 will do it", 2026-12-03 00:52 Cairo, relayed by Main. Bot-008 starts at `docs/modules/tax/KICKOFF.md` (T0 and T1 first). D-18 (statutory signer) is still pending, so no statutory figure is activated. Consumer adoption M1 to M6 edits Bot-001 sales and purchasing modules and Bot-003 costing: comment on the owning issue first (AGENTS.md area rule).
