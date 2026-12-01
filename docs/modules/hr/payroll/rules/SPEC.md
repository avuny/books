# HR 06 Compliance rules engine (data-driven)

| | |
|---|---|
| Version | 0.1 · 2026-12-01 |
| Status | **Proposed**, nothing here is approved until Khaled records decisions (see `DECISIONS.md` in the hr folder) |
| Owner | unassigned (Khaled decides which bot) |
| Phase | Phase 2 Money and self-service |
| Product module | `hr_payroll` |
| Depends on | payroll (hard). |
| Parent | [`../../README.md`](../../README.md), [`../../SPEC.md`](../../SPEC.md) (shared rules H1 to H14 apply to this module) |
| Nav | [`../NAV.md`](../NAV.md) |

## 0. Reading order for agents
`AGENTS.md`, `docs/modules/hr/SPEC.md` sections 1 to 6, then this file, then your PROGRESS file. The shared SPEC wins over this file. Record any deviation in PROGRESS.

## 1. Purpose and non-goals
Income tax and withholding come from the core tax module (docs/modules/tax, TaxCalculationPort, effective-dated bracket sets, signed off by the owner or accountant), HR stores only the result and the rule version id. Social insurance, and similar statutory calculations that are not taxes, are data in HR: effective-dated rule sets with brackets, caps, floors and percentages. Code contains the evaluator only. The Egypt pack is shipped as editable data that the owner or an accountant verifies and signs off before use.

Out of scope: Hardcoded rates, thresholds or dates anywhere in code or tests of production behavior. Legal advice. The spec states no statutory figure on purpose.

## 2. Feature gate and navigation
- Product module key: `hr_payroll`. Each HR item is its own switchable product module (see `../SPEC.md` section 4). `hr_core` is the required base: every other HR module `dependsOn` it. `hr` itself is only the sidebar group and the docs folder, with no business logic.
- Disable rule class: `none`. Enable and disable follow FEATURES-SPEC section 6 by analogy (drafts block disabling, no data deleted, posted records never touched).
- `canDisable(orgId)` returns blockers as data: unresolved drafts and pending approvals of this module, product modules that depend on it and are on, and any record that would be orphaned. Re-enabling restores the exact prior state and the stored role grants.
- While off: routes refuse writes with the stable module-off code, the sidebar items disappear, stored data and role grants stay.
- Sidebar items, route prefixes, permission keys and labels for this module are listed in [`../NAV.md`](../NAV.md). Phase 0 checks the real registry format first.

## 3. Data
Every tenant table has a non-null `org_id`, money is bigint minor units, ids are uuid, tables follow the repo's schema conventions and migrations are append-only. Table list (columns are a starting point, Phase 0 finalizes them against the repo):
- hr_rule_sets: org_id (nullable for platform-provided packs), code, country, name, status (DRAFT, ACTIVE, RETIRED)
- hr_rule_versions: rule_set_id, effective_from, effective_to, created_by, signed_off_by and signed_off_at (required before ACTIVE for any statutory set)
- hr_rule_parameters: version_id, key, value (integer basis points or minor units, never float), unit
- hr_rule_brackets: version_id, order, from_minor, to_minor (nullable), rate_bps, fixed_minor
- hr_rule_assignments: which employees or contract types a rule set applies to

## 4. Business rules
- R1 The evaluator supports: flat percentage with floor and cap, progressive brackets, fixed amounts, and a tax-exempt allowance. Anything it cannot express is a task for a new evaluator type, not a code constant.
- R2 A rule version is immutable once any payslip used it. Changes are a new version with a new effective date.
- R3 The payslip stores the version id and the parameters it used.
- R4 Activating a statutory rule set needs a sign-off record (who and when). Draft sets calculate in preview only.
- R5 Test fixtures use clearly fictional rates labeled TEST. No real statutory figure appears in code, in tests meant as truth, or in this spec.
- R6 Arabic labels for every rule and payslip line are part of the data.

## 5. API and permissions
- Routes are org scoped under `/organizations/{orgId}/hr/...`, one endpoint per file, services return `Result`, errors are UPPER_SNAKE codes in `@avuny/contracts`, all copy in en and ar locale files.
- Permissions added to the registry (product module `hr`): hr_rule_set: list, create, read, update, delete, activate, sign_off.
- Scope (own, direct reports, all) is applied in the service, see module 13.

## 6. Integration with the main app
- Roles and permissions: registry entries and the shared scope rules (module 13).
- Audit: an activity-log event for every state change, no sensitive values in metadata.
- Party and accounting: only through their services. Accounting posts only where this file says so.
- Attachments: through the attachments module when it exists (`docs/modules/attachments/SPEC.md`, owner decisions pending). Until then document panels stay hidden and no bytes are stored in HR tables.
- Import and export: through the import-export platform, with an explicit export permission.

## 7. UI
Rule set editor with version timeline and effective dates, bracket table editor, preview calculator for a sample salary, sign-off dialog, diff between versions.
Every screen: en and ar, RTL, keyboard operable, dark and light, empty, loading and error states, screenshots inspected before the work is called done.

## 8. Acceptance criteria
- AC1 Evaluator reproduces hand-computed results for flat, capped, progressive and exempt cases using TEST data.
- AC2 A used version cannot be edited.
- AC3 Activating a statutory set without sign-off is refused.
- AC4 Changing rates for a future date leaves past payslips reproducible.
- AC5 No numeric statutory constant exists in production source (a test greps the module for forbidden literals list kept in the test).
Each criterion maps to a named test in this module's TEST-PLAN.

## 9. Open decisions (all OPEN until Khaled records them)
- D-HR-12 Who signs off the Egypt pack: Khaled, or his accountant? The pack is not activated by any bot until that person confirms the figures.
- D-HR-13 Are rule sets platform-provided and read-only to organizations, or organization-owned copies? Recommendation: platform pack plus organization copy to override.

## 10. Files the owning bot creates at kickoff
Copy `docs/templates/MODULE-PROGRESS.md` and `docs/templates/TEST-PLAN.md` into this folder as `PROGRESS.md` and `TEST-PLAN.md`, and write `IMPLEMENTATION-PLAN.md` with task ids, done-when and gates. The kickoff prompt is `docs/modules/hr/kickoff/06-payroll-rules.md`.
