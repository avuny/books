# HR suite: decisions

> **Owner answers 2026-12-01 (Khaled, WhatsApp 19:37):** HR defaults and the module decision are approved as listed here. Implementation owner is not assigned yet, nobody starts. Statutory figures stay DRAFT until an accountant verifies them and Khaled approves. See `docs/decisions/DECISIONS-ANSWERS-2026-12-01.md`.

Every decision D-HR-1 to D-HR-27 is APPROVED 2026-12-01. The recommendation was a proposal until Khaled approved it, and the approval is recorded here with its date and source.

| ID | Decision | Recommendation | Status |
|---|---|---|---|
| D-HR-1 | Which bot owns the HR suite? | Khaled decides. A bot with no open module work. | APPROVED 2026-12-01 |
| D-HR-2 | Employee link to Party | Optional link, no duplicate master. | APPROVED 2026-12-01 |
| D-HR-3 | National id at rest | Encrypt with a per-organization key if a field-encryption helper exists, otherwise mask and restrict. | APPROVED 2026-12-01 |
| D-HR-4 | Branches | Reuse an existing organization branch concept if one exists, else HR-only work units. Phase 0 checks. | APPROVED 2026-12-01 |
| D-HR-5 | Attendance sources v1 | Web and mobile manual clocking. Devices later. | APPROVED 2026-12-01 |
| D-HR-6 | Overtime approval | After the fact with manager approval. | APPROVED 2026-12-01 |
| D-HR-7 | Leave approval chain | Manager then optional HR. | APPROVED 2026-12-01 |
| D-HR-8 | Statutory leave types seed | Seed only after the owner or accountant confirms the figures. | APPROVED 2026-12-01 |
| D-HR-9 | Payroll period | Monthly only in v1. | APPROVED 2026-12-01 |
| D-HR-10 | Payroll payment | Posted through the accounting payment path (payroll_payment event). No HR-only paid flag. | APPROVED 2026-12-01 |
| D-HR-11 | Payroll accounts and mapping keys | Accountant approves the new mapping keys and default chart accounts in ACCOUNTING.md section 2. | APPROVED 2026-12-01 |
| D-HR-26 | Leave liability journal | Not posted in v1. Report only (module 14). Add a provision journal later if the accountant asks. | APPROVED 2026-12-01 |
| D-HR-27 | HR field and docs files | Registry and accounting changes are made in the repo registry files listed in REGISTRY.md and ACCOUNTING.md, one PR per product module. | APPROVED 2026-12-01 |
| D-HR-12 | Who signs off the Egypt compliance pack | Khaled or his accountant. No bot activates a statutory pack. | APPROVED 2026-12-01 |
| D-HR-13 | Rule set ownership | Platform pack plus organization copy to override. | APPROVED 2026-12-01 |
| D-HR-14 | Loan interest | None in v1. | APPROVED 2026-12-01 |
| D-HR-15 | Expense categories and thresholds | Seeded empty, organization sets them. | APPROVED 2026-12-01 |
| D-HR-16 | Public career page | Not in v1. | APPROVED 2026-12-01 |
| D-HR-17 | End-of-service rules | Rule data with the same sign-off as payroll rules. | APPROVED 2026-12-01 |
| D-HR-18 | Pay review from ratings | Out of v1. | APPROVED 2026-12-01 |
| D-HR-19 | Reminder channel | In-app only in v1. | APPROVED 2026-12-01 |
| D-HR-20 | Self-service for non-members | Members only in v1. | APPROVED 2026-12-01 |
| D-HR-21 | Sensitive read access log | Yes for compensation and payslips. | APPROVED 2026-12-01 |
| D-HR-22 | Default grants for HR roles | HR Admin all, HR Officer all except payroll approve and sensitive, Payroll Officer payroll, Manager direct reports, Employee own. | APPROVED 2026-12-01 |
| D-HR-23 | First reports | Headcount, absence, leave liability. | APPROVED 2026-12-01 |
| D-HR-24 | Phase 4 add-ons | Start only when Khaled asks. | APPROVED 2026-12-01 |
| D-HR-25 | Replace the single catalog row hr with the split product modules | Yes. Update MODULAR-MULTI-INDUSTRY-PLATFORM.md in P0. Khaled steered this split in chat; recorded here as a proposal until confirmed in DECISIONS. | APPROVED 2026-12-01 |
