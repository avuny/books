# Decisions needed from Khaled, 2026-12-01

Status: ANSWERED 2026-12-01 19:37, see `DECISIONS-ANSWERS-2026-12-01.md` for the answers, pending items and order. Original status: a question sheet. Nothing here is decided until Khaled answers. Answer in one reply like "1 A, 2 yes, 3 B". A marked pick (judgment) is Bot-001's recommendation, not an approval. After the reply, the answers are recorded here with date and source and the actions below are carried out.

Sources checked live on 2026-12-01: open PRs and CI on dev, dev migration journal (66 entries, last 0065_assembly_orders), issues #204 and #434, docs/proposals/standalone-sales-receipt.md (PR #366), docs/modules/attachments/SPEC.md section 10, docs/modules/hr/DECISIONS.md, docs/modules/tax/DECISIONS.md, docs/proposals/multi-industry-app-model.md.

## Part 1. Sales and dashboard
**1. Dashboard legend keyboard behavior.** What should happen when someone tabs to a chart legend?
Why: the SPEC says "keyboard focus on legend" but gives no behavior, so I have not built it.
A) Each legend item is a tab stop. Enter or Space shows or hides that series, arrow keys move between items. (judgment)
B) Legend is not focusable. The "view as table" toggle, already built, is the keyboard path.
C) Skip for now.
Do: A builds it with a keyboard e2e in en and ar. B records the rule in the dashboard SPEC. C records it as deferred.

**2. Put the build agent back full time on sales and dashboard?**
Why: HR, tax and industry docs pulled me away. Sales dialog states, populated screenshots (RTL, dark, mobile) and the 500ms proof are not done.
A) Yes, full time now. (judgment)  B) No, keep docs and reviews first.
Do: A drops new docs work and works the sales and dashboard list, reporting only merges and blockers.

**3. S1 multi-delivery picker (invoice from several deliveries).** Build it?
A) Yes, after item 1. (judgment)  B) Later.
Do: A adds it to the sales queue with a real-browser e2e.

**4. Standalone sales receipt (#366), question 1.** Does "POS quick sale is live" mean the delivery-based receipt, with the missing part being starting a sale from scratch?
A) Yes. (judgment)  B) No, tell me what it meant.
**5. Walk-in customer.** A) One shared Walk-in customer per organization. (judgment)  B) A customer on every sale.
**6. Payments for the quick sale.** A) Cash and bank only now. (judgment)  B) Card and split payments too.
**7. If a sale fails halfway.** A) Resumable or reversible is acceptable. I run a spike first, and if the whole sale fits the Workers limit I switch to all-or-nothing. (judgment)  B) Must be all-or-nothing, even if it means a bigger refactor.
**8. Printed or PDF receipt.** A) Later. (judgment)  B) Now.
Do for 4 to 8: I update #366 with the answers, merge it as the approved proposal, and open the New sale screen work as the first issue. Nothing is built before the spike.

## Part 2. Repo order
**9. Migration numbering rule.** Several PRs want the same numbers. #417 and #420 both use 0063 (taken on dev), #203 uses 0055 (taken), #408 wants 0066 to 0069.
A) First to merge takes the next free number, every other PR renumbers at its own merge time, and I do the renumber work. (judgment)  B) Reserve fixed ranges per PR now.
Do: A: no change to the journal now. I renumber with a fresh snapshot check at each merge and never touch the frozen 0036 and 0054.

**10. #203 (restore the platform audit TRUNCATE guard).** It carries a migration numbered 0055, which dev already used.
A) Renumber and merge after my review. It is a security guard on platform audit data. (judgment)  B) Keep held.
Do: A: renumber to the next free number, rerun CI, merge on green, report.

**11. Campaign docs: #405 (spec v1 rewrite) versus #417 (code with its own spec).**
A) #405 is the spec of record, #417 and #420 become code only and point to it. (judgment)  B) The spec inside #417 wins, close #405.
Do: A: merge #405, then rebase and renumber #417 and #420 as plain code PRs. B: close #405 with a note.

**12. #408 offline sync (CI green, +115k lines, 92k are migration snapshots).** My review found no blocker. The two defects I found (idempotency key scope, weak hash) are fixed in the PR. Not reviewed in depth: conflict-resolution branches and the mobile screens.
A) Approve merge after I finish the conflict-resolution review and CI is fresh. (judgment)  B) Split into server only and mobile. C) Hold.
Do: A: finish the review, post findings, renumber if needed (rule 9), merge, verify dev, report.

**13. #439 mobile redesign (stacked on #408).**
A) Merge after #408 lands, rebase, CI green and a code review. I make no claim that the screens look right, because it has no inspected screenshots. (judgment)  B) Wait for device screenshots first.

## Part 3. Owners and the big new suites
**14. Who owns the HR suite (issue #434)?**
Why: docs exist, no bot is assigned, nothing starts until you name one.
Options: name a bot. My view (judgment): not Bot-001 (sales and dashboard) and not Bot-002 (currency). A free bot or a new one.
Do: I post your choice on #434 and the kickoff prompt for hr_core in docs/modules/hr/kickoff is what that bot starts from.

**15. Who owns the core tax module (docs/modules/tax)?**
Why: tax must exist before HR payroll and before sales and purchases can drop their hardcoded rate.
A) A different owner from HR, starting first. (judgment)  B) Same bot as HR, tax first.
Do: I post your choice on a new tax issue and point to Prompt A in docs/modules/tax/KICKOFF-PROMPTS.md.

**16. HR is split into 12 switchable product modules, replacing the single "hr" catalog row (D-HR-25).** Confirm?
A) Yes. (judgment)  B) No, keep one hr module.
Do: A: the change to MODULAR-MULTI-INDUSTRY-PLATFORM.md is made in HR phase 0. B: I rewrite the HR docs as one module.

**17. Tax becomes its own product module, on by default for new organizations, replacing the `feature.tax_rates` row (D-TAX-2, D-TAX-9).** Confirm?
A) Yes. (judgment)  B) No, keep tax as a feature flag.
Do: I update FEATURES-SPEC and the tax REGISTRY accordingly.

**18. Who signs off statutory rates and brackets (VAT, withholding, income tax, social insurance; D-TAX-3, D-HR-12)?**
Options: you, your accountant, or both. Say who. No bot enters or activates a statutory figure, and the Egypt seed stays DRAFT until that person signs.
Do: I record the name in both DECISIONS files.

## Part 4. Attachments
**19. Attachments A1: use Cloudflare R2 for storage?** This needs you to create a bucket and bind it to the Worker, which only you can do.
A) Yes, R2. I send you the exact bucket name and binding to create. (judgment)  B) Another store, say which.
Do: A: nothing is built until the bucket exists. Meanwhile AT1 runs on the in-memory fake.
The other attachment items are in the defaults below (A2 to A8).

## Part 5. Gates and release
**20. #204 (subscription defects) blocker.** The fix #431 is on dev. I reviewed it against all 7 items and it matches (comment on #204).
A) Clear the release blocker and let #202 merge on its own review. (judgment)  B) Keep it until Bot-002 confirms.
Do: A: I close #204 with the review link and update the readiness list.

**21. Release to main.** Not now, but do you want me to prepare a release candidate check?
A) Yes, prepare the checklist (migration order, #391 and #392 proof, half-up, prod errors, anything red) and wait for your explicit OK before any release. (judgment)  B) Not this week.
Do: A: I send the checklist. No release happens without your explicit OK.

## Defaults I will use unless you object
These do not block the first phases. Say "object 3" or "object D-TAX-4" to change one.

**No decision needed.** #335, #325, #324, #313 and #299 are already closed (checked). #331 and #437 are already merged.

**HR (docs/modules/hr/DECISIONS.md).** D-HR-2 employee link to Party is optional. D-HR-3 national id: encrypt if a helper exists, otherwise mask and restrict. D-HR-4 reuse an existing branch concept, otherwise HR-only work units (phase 0 checks). D-HR-5 manual web and mobile clocking, no devices. D-HR-6 overtime approved after the fact by a manager. D-HR-7 manager then optional HR approval. D-HR-8 leave types seeded only after sign-off. D-HR-9 monthly payroll only. D-HR-10 salary payment through the accounting payment path. D-HR-11 accountant approves new account mapping keys. D-HR-13 platform pack plus an organization copy. D-HR-14 no loan interest. D-HR-15 expense categories seeded empty. D-HR-16 no public career page. D-HR-17 end-of-service rules are data with the same sign-off. D-HR-18 no pay review from ratings. D-HR-19 in-app reminders only. D-HR-20 members only. D-HR-21 sensitive reads logged for compensation and payslips. D-HR-22 default role grants as listed. D-HR-23 first reports headcount, absence, leave liability. D-HR-24 phase 4 add-ons only when you ask. D-HR-26 no leave liability journal in v1. D-HR-27 one PR per product module for registry and accounting changes.

**Tax (docs/modules/tax/DECISIONS.md).** D-TAX-4 round per line, half up. D-TAX-5 rates in basis points unless a statutory rate needs finer. D-TAX-6 inclusive pricing in v1. D-TAX-7 sidebar under accounting settings. D-TAX-8 social insurance stays in HR. D-TAX-10 no e-invoicing adapter in v1. D-TAX-11 guided VAT settlement later. D-TAX-12 payroll depends softly on tax. D-TAX-13 adoption order sales invoice first.

**Industry proposal (docs/proposals/multi-industry-app-model.md).** D-IND-1 to D-IND-12 stay OPEN and I take no action on them until you send the industry suite list. D-IND-13 owner waits for that list.

**Attachments A2 to A8 (docs/modules/attachments/SPEC.md section 10).** A2 default 10 MB per file, 25 MB on paid plans (placeholder). A3 file type list from section 5, no SVG, HTML or archives. A4 attachments on all plans, placeholder storage set in the admin app. A5 30 day delete grace. A6 no malware scanning for now. A7 module order as written. A8 attachments included in data export, and files kept 30 days after an organization closes so it can still export (my proposal, not in the SPEC).

## What I do after your reply
Per item, as written under each question. In addition: I record every answer in the owning file (DECISIONS files, proposal, SPEC) with the date and WhatsApp message id as source, in one docs PR, and post the owner choices on #434 and the tax issue. Merges to dev follow the standing grant (substantive review plus fresh green CI). Nothing goes to main without your explicit OK. No production writes, no seed, no deploy.

## WhatsApp text (same content, split to one screen each)
The same questions are sent as numbered parts: Part 1 items 1 to 8, Part 2 items 9 to 13, Part 3 items 14 to 18, Part 4 items 19 to 21, Part 5 the defaults list. Reply format: "1 A, 2 A, 3 yes, 14 Bot-5 ..." and "object <id>" for any default.
