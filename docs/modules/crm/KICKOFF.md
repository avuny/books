# Kickoff: CRM (owner Avuny-Bot-005)

Status: ready to start. Source of every approval below: Khaled, WhatsApp 2026-12-01 19:37 to 19:49 Cairo, recorded in `docs/decisions/DECISIONS-ANSWERS-2026-12-01.md` (PR #453). If this file and that file disagree, that file wins and you report the mismatch.
Owner: Avuny-Bot-005 (Khaled, 2026-12-01 19:48). This file is self-contained. The module specs it points to are the detail, the rules here are the limits.

## 1. Approved decisions that bind CRM
| ID | Answer |
|---|---|
| D-11 | PR #405 (`docs/modules/crm/campaign/SPEC.md` v1.0) is the single authoritative Campaign spec. #417, #420 and every other campaign PR implement and reference it. No competing spec text anywhere. |
| D-9 | Migration numbers: next free at merge time, first merged takes it, others renumber. Never reuse. |
| D-5 | Walk-in customer is Sales, not CRM. Do not add one. |
| Statutory | Not applicable to CRM. |
| Release | No release to main without Khaled's explicit OK. |

## 2. Not yet approved by Khaled (do not treat as decided)
The open CRM decisions D-CRM-1 to D-CRM-11 in `docs/modules/crm/IMPLEMENTATION-PLAN.md` section 3 and `campaign/IMPLEMENTATION-PLAN.md` section 3 are proposals with recommendations. Khaled has approved only D-11a (campaigns in scope, attribution and reporting only, no sending). Until he answers the rest, build only what the recommendations make safe: fixed seeded pipeline stages (no `crm_pipeline_stages` table), one `owner_id`, manual handoff to Sales, no tags or segmentation, no quotation fields, no support ticketing, no sending. If a task needs a different choice, record the question in PROGRESS and escalate. Main has asked Khaled to approve the recommendations as a block.

## 3. Scope and non-scope
In scope: `crm` product module (leads, opportunities, pipeline stages seeded, activities) and the campaign slice (campaign record, static recipient list, first-touch `campaign_id` on leads, per-campaign report). Non-scope: sending anything (no send endpoint, sequences, open or click tracking), lead scoring, telephony or email-provider integration, customer portal, industry flavours, quoting, invoices, stock, journals, employee records, support ticketing, currency conversion (Bot-002 owns currency; CRM stores `currency_code` per opportunity and groups sums by currency).

## 4. Dependencies and order
Hard: core, organizations and membership, entitlements (`module.crm`), Party service for conversion. Optional: Sales (never imported). Order:
1. Review and merge #405 (spec only, Bot-001 reviews).
2. Rebase #417 (campaign contracts, tables, registry) on dev, renumber its migration (it uses 0063, dev is past 0065 and #408 wants 0066 to 0069), drop its own spec text and point to `docs/modules/crm/campaign/SPEC.md`. CI green. Bot-001 merges.
3. Rebase #420 (campaign service, routes, lead attribution) on #417 merged, renumber, same rules.
4. Then campaign web (CAM-P3), reporting and disable behaviour (CAM-P4), hardening (CAM-P5), per `docs/modules/crm/campaign/IMPLEMENTATION-PLAN.md`.
5. Lead, deal, pipeline and activity splits follow their own plans under `docs/modules/crm/<split>/`, one split per PR series, after the D-CRM answers above.

## 5. First PR and sequence
First PR is yours: rebase and renumber #417. Steps: fetch dev; `git rebase`/merge dev; renumber migration to next free (verify journal on fresh dev); update `meta/_journal.json` and snapshot consistently; point doc references to #405; run typecheck, lint, unit, `test:int`; push; report head SHA and CI. Do not start #420 until #417 is merged.

## 6. Registry, permission and event contract steps (per resource)
1. Contracts first (`packages/contracts/src/crm/`): constants, errors, schemas, locales en and ar.
2. Registry entry in `packages/contracts/src/modules/registry.ts` with `productModule: "crm"`, sidebar item with `requiresModuleEnabled: true`, actions; `product-modules.ts` entry for `crm` (`dependsOn: core`, `integratesWith: sales`).
3. Sidebar permission map line in `apps/server/src/api/modules/sidebar/sidebar.permission-map.ts`; route mount in `apps/server/src/api/routes.ts`.
4. Role labels in `packages/contracts/src/role/locales/{en,ar}.json`.
5. Domain events are versioned (`crm.lead.converted`, `crm.opportunity.won`, `crm.opportunity.lost`). Sales never imports CRM internals and the reverse.
6. `pnpm codegen` and `pnpm api:generate`, then web.

## 7. Tests and evidence required
Per `docs/modules/crm/campaign/TEST-PLAN.md` (CAM-AC1 to AC8): permission matrix, tenant isolation, first-touch attribution never overwritten, `CRM_MODULE_DISABLED` while the module is off, full campaign flow with Sales disabled creating no Sales document, report revenue grouped by currency with cost beside it and no ROI, en and ar parity script, RTL screenshots inspected, migration applies clean on a fresh DB and on top of dev.

## Rules that apply to every PR (approved or standing)
- **Branch and merge.** Branch off `dev`, PR into `dev`. Never `main`. Never dispatch the CI & Deploy workflow (it deploys to production). Real git pushes only. Bot-001 reviews and merges to dev on a substantive review plus fresh fully green CI (unit, API int, platform int, web e2e, typecheck/build). Do not merge your own PR unless that standing rule is told to you again.
- **No production.** No production writes, seeds, wipes, rollout or deploy. No production release without Khaled's explicit OK each time (D-21). Preparing a release checklist is allowed, it is not a release.
- **Migrations (D-9, approved).** Append-only. Take the next free number at the moment you merge, checking a freshly fetched `dev` and `packages/db` journal, not a stale local copy. The first PR merged takes the number, later PRs renumber at their own merge. Never reuse a number. Never edit or bump frozen entries (0036, 0054 inversions). The drizzle migrator only runs entries whose `when` is greater than the newest ledger `created_at`, so keep `when` increasing. Check the number again right before merge.
- **Money** is bigint minor units in the DB, strings in contracts. Every tenant row has non-null `organization_id`. Every route is `/organizations/{orgId}/...`. Services return `Result`. Errors are `UPPER_SNAKE` codes in `@avuny/contracts`.
- **Statutory rule (approved).** Statutory rates, tax brackets, social insurance rules, leave entitlements and end-of-service rules are never activated by an AI agent alone. An accountant verifies them and Khaled gives final approval. Unapproved packs stay DRAFT, with effective dates, legal references and approval history kept. Tests may use named TEST fixtures only, never a statutory number as truth.
- **Evidence.** CI is the only proof for integration and e2e tests. Never claim a screen is done without inspected screenshots (en and ar, RTL, light and dark, mobile width). Never claim a performance target is met unless measured. Update `PROGRESS.md` in the same commit as the work and tick nothing without evidence. CHANGELOG `Unreleased` entry for every user-visible change.
- **Do not expand scope.** A new product or architecture question goes to Khaled through Main, not into code.
- **Escalate (and stop that item only)** when: a decision marked PENDING or NOT DECIDED is needed; CI is red for a reason you cannot tie to your change; a migration number or registry conflict you cannot resolve by the D-9 rule; any request to touch production, `main`, secrets or another bot's module; anything that would put a statutory figure into active data.
- **Report format.** Short. Merges, blockers, risky diffs, with PR link, head SHA and CI result.

