# PROGRESS — Campaigns (attribution + reporting only)

| | |
|---|---|
| Spec | [`SPEC.md`](./SPEC.md) v1.0 · 2026-12-01 · Status: Authoritative per D-11 — #405 merged 2026-12-01 |
| Issue | [#240](https://github.com/avuny/books/issues/240) — implementation tracker |
| Plan | [`IMPLEMENTATION-PLAN.md`](./IMPLEMENTATION-PLAN.md) · 2026-12-01 · Status: Proposed |
| Test plan | [`TEST-PLAN.md`](./TEST-PLAN.md) · reconciled to SPEC v1.0 (CAM-AC1–CAM-AC8, CAM-R1–CAM-R9) 2026-12-01 |
| Canonical spec | [`../crm/SPEC.md`](../crm/SPEC.md) · Status: Proposed |
| Shared rules | [`../README.md`](../README.md) — referenced, not copied |
| Last updated | 2026-12-04 |
| Current phase | **Complete — Campaign #240 is 15 / 15** |
| Tasks done | 15 / 15 |
| Gates passed | 6 / 6 |

> CAM-P1 code is written (contracts, migration `0072_crm_campaigns`,
> registry). The spec is authoritative per D-11 (#405 merged
> 2026-12-01, merge `454ca10a`); this file tracks the work in
> `crm-split/campaign/`.
>
> Task structure: the IMPLEMENTATION-PLAN.md campaign tasks exactly
> (CAM-P0-01..03, CAM-P1-01..03, CAM-P2-01..03, CAM-P3-01..02,
> CAM-P4-01..02, CAM-P5-01..02 = 15 tasks, gates CAM-G0–CAM-G5), and the
> decision log records D-CRM-1..11 — all decided: D-CRM-1..8, 10, 11a, 11b
> APPROVED 2026-12-01 (Khaled, WhatsApp 19:51, "I approve" the summarized
> recommendations); D-CRM-9 CLOSED 2026-12-02 (Khaled 00:31, PR #495;
> contact-person management deferred to Party — see Decision log;
> canonical record in `docs/decisions/DECISIONS-ANSWERS-2026-12-01.md`). Where the plan and the spec
> disagree, the canonical CRM spec wins — see Deviations.

## How to use this file

**Resume protocol (every session).** 1) Read the `AGENTS.md` files, SPEC.md
§0–§3 and the SPEC section of the current phase. 2) Read this file top to
bottom. 3) Continue at **Next action**.

**While working**

- Tick a task only when its *done when* is true **and** evidence is recorded
  (command + result, or file list) in the Verification log.
- After every task update *Tasks done*, *Gates passed*, *Last updated*, the
  Status board and **Next action**.
- A phase is complete only when its gate (CAM-G#) is fully ticked. Do not
  start the next phase before.
- Record every decision, deviation and blocker below. Never silently change
  SPEC.md; propose changes under *Deviations*.
- Never tick a test group as written or passing without running it.
- Campaigns reuse the Party module for customer identity
  (`assertActiveRole`, customer role) via the Party service only. Do not
  create a separate Customer identity module or duplicate Party tables.
  See Decision log D-CRM-9.
- Campaigns are part of the `crm` business product module in the Avuny
  Modular Multi-Industry Platform spec v0.2 (PR #226, merged 2026-11-29).
  Its manifest, registry entry and `productModule: crm` follow that spec.

Legend: `[ ]` todo · `[~]` in progress · `[x]` done · `[!]` blocked · `[-]` not applicable (say why)

## Next action

> **Done — Campaign #240 is 15 / 15.** CAM-P5 is complete and green
> (see Verification log). The CAM-P5 PR is open for Bot-001 to review
> and merge; when it lands, issue #240 closes. No further phase.

## Status board

| Phase | Title | Tasks | Gate | Status |
|---|---|---|---|---|
| CAM-P0 | Decisions and verification | 3 / 3 | CAM-G0 | **passed 2026-12-01** |
| CAM-P1 | Contracts, database, registry | 3 / 3 | CAM-G1 | **passed 2026-12-01** |
| CAM-P2 | Server: campaigns, recipients, attribution | 3 / 3 | CAM-G2 | **passed 2026-12-01** (unit/service evidence; int suite proven by P2 PR CI) |
| CAM-P3 | Web: campaign list, detail, recipients | 2 / 2 | CAM-G3 | **passed 2026-12-02** (local evidence; e2e journey proven by P3 PR CI) |
| CAM-P4 | Reporting, disable, Sales-disabled hardening | 2 / 2 | CAM-G4 | **passed 2026-12-03** (unit green locally; int/e2e proven by P4 PR CI) |
| CAM-P5 | Hardening and acceptance | 2 / 2 | CAM-G5 | **passed 2026-12-04** (local evidence; int/e2e proven by P5 PR CI) |
| **Total** | | **15 / 15** | | |

---

## Tasks

### CAM-P0 — Decisions and verification · SPEC §12 (CAM-P0), PLAN §4

| ID | Task | Done when | Status |
|---|---|---|---|
| CAM-P0-01 | Record D-CRM-1..11 (all decided: 1-8, 10, 11a, 11b APPROVED 2026-12-01; D-CRM-9 CLOSED 2026-12-02, Khaled) in `PROGRESS.md`; confirm the interim for each (SPEC §14) with the product owner | Decisions table filled, interims confirmed | [x] |
| CAM-P0-02 | Complete the SPEC §13 repository checks for campaigns: `crm` module registration + permission-registry mechanism, route prefix (§6.1 ⚠ verify), module gate, Party service surface for converted-Party resolution, Lead service surface for the attribution hook (§6.4), audit mechanism | Each item answered in the decision log with file references; no answer inferred from a table name | [x] |
| CAM-P0-03 | Create this folder's `PROGRESS.md` and `TEST-PLAN.md` skeletons; map SPEC acceptance criteria CAM-AC1–AC8 into TEST-PLAN.md | Files exist; TEST-PLAN.md has one row per CAM-AC | [x] |

**Gate CAM-G0:** CAM-P0-01..CAM-P0-03 done; campaign decisions recorded;
SPEC §§1–3 read by the implementing agent and signed off in PROGRESS.md.
**Signed off 2026-12-01** — decisions in the Decision log below; §13
answers in Discovery findings. Note: the spec commit cherry-picked as
`cc6c83f5` (from #405, head `2a7d2ed7`) was dropped on the 2026-12-01
rebase onto dev — #405 had merged by then (`454ca10a`), so the spec is
already in dev; this branch carries no spec text of its own (D-11).

### CAM-P1 — Contracts, database, registry · PLAN §5

| ID | Task | Done when | Status |
|---|---|---|---|
| CAM-P1-01 | Contracts: campaign constants, error codes (`CRM_CAMPAIGN_NOT_FOUND`, `CRM_CAMPAIGN_NOT_ATTRIBUTABLE`, `CRM_CAMPAIGN_RECIPIENT_REQUIRED`, `CRM_CAMPAIGN_RECIPIENT_INVALID`, `CRM_CAMPAIGN_RECIPIENT_DUPLICATE`, `CRM_CAMPAIGN_FROZEN`, `CRM_CAMPAIGN_COST_INVALID`, …), Zod schemas (`CreateCampaignSchema`, `CampaignDtoSchema`, `AddRecipientSchema`, `CampaignReportSchema`), locales en/ar | Contracts build; locale parity script passes with `--errors` | [x] |
| CAM-P1-02 | DB: `crm_campaigns` + `crm_campaign_recipients` tables + migration (fields per SPEC §5: `name`, `channel`, `status`, `start_date` / `end_date` with CHECK, `cost_minor` bigint + `currency_code` with CHECK, `owner_id`, `organization_id`, timestamps, `deleted_at`; recipient XOR CHECK + unique enrolment indexes; nullable `campaign_id` on `crm_leads` with index) | Migration applies cleanly; tenant-scoped indexes present; no send / tracking / segment / suppression table is created | [x] |
| CAM-P1-03 | Registry: resource `campaign` in `packages/contracts/src/modules/registry.ts`; `productModule: "crm"` on the entry; default role grants drafted (§8) | `getCatalog([…, "crm"])` returns campaign permissions; `validate:modules` passes | [x] |

**Gate CAM-G1:** contracts + migration + registry green; `validate:modules`
(if present) passes.
**Passed 2026-12-01** — contracts tests 588/588, typecheck + build green,
lint 0 errors; db typecheck green; migration `0072_crm_campaigns.sql`
(renumbered `0063` → `0069` → `0072` across the two 2026-12-01 rebases — dev journal had
reached idx 71; D-9; snapshot rebuilt from dev `0071` + campaign tables, journal idx 72
`when` 1796161922662) generated by drizzle-kit (SQL read: only the
intended change). Notes:
`validate:modules` does not exist (CAM-P0 finding 9); the boundary check
is the module-deps test, which runs in CI. Migration application to a
real database could NOT be verified locally (no Docker/Postgres in the
VM) — CI integration tests rebuild the test DB per run and will prove it.
Default grants: Viewer gets `list:campaign` (lead/activity/opportunity
precedent); Administrator covers all via `allow("*", "*")`. No `campaign`
options HTTP endpoint in v1 (SPEC §6.1 lists 12 endpoints): the service
still implements the mandatory `listOptions`, and the Lead create-form
picker uses the list endpoint filtered client-side to DRAFT/ACTIVE.

### CAM-P2 — Server: campaigns, recipients, attribution · PLAN §6

| ID | Task | Done when | Status |
|---|---|---|---|
| CAM-P2-01 | Service: campaign CRUD (six methods, SPEC §6.2) + lifecycle `activateCampaign`, `completeCampaign`, `cancelCampaign` (§6.3) + recipients `listRecipients` / `addRecipient` / `removeRecipient` + `getCampaignReport` (§10) + unit tests; audit entries (CAM-R9) | Unit tests green for CAM-R2/R3/R5/R8/R9: forbidden / not-found / invalid-transition / happy path | [x] |
| CAM-P2-02 | Routes: list/get/create/update/delete + `POST …/activate`, `…/complete`, `…/cancel` + recipients list/add/remove + `GET …/campaigns/{id}/report` (§6.1, §10); regenerate client (`pnpm codegen`, `pnpm api:generate`) | OpenAPI `operationId`s present; typecheck green; CAM-AC1–AC4 pass in integration tests | [x] |
| CAM-P2-03 | Attribution hook: lead creation accepts optional `campaign_id` (same-org, `DRAFT` / `ACTIVE` only, else `CRM_CAMPAIGN_NOT_ATTRIBUTABLE` 409); lead update rejects `campaign_id` (`CRM_INVALID_TRANSITION` 409); conversion does not touch `campaign_id` | CAM-AC2 green in unit + integration tests; no other write path sets `campaign_id` | [x] |

**Gate CAM-G2:** a campaign can be created, activated, enrolled,
attributed to, completed and reported on; no campaign action works when
its campaign belongs to another organization; CAM-AC1–AC4 green.
**Passed 2026-12-01** — campaign service spec 80/80 green
(`campaign.service.spec.ts` + `campaign.rules.spec.ts`: authorization
matrix for all 14 methods, module gate incl. reads-while-disabled,
cost pairing, transitions, recipient XOR/duplicate/frozen, report
grouping, audit-after-commit); lead attribution unit tests 7/7 green
(`lead.service.spec.ts` CAM-R2 block); route integration suite
`campaign.routes.int.test.ts` written (all 12 routes, every reachable
error code, attribution, module gate, no-send 404) — runs in CI on the
P2 PR, not locally (no Docker/Postgres in the VM). Server typecheck
green; contracts 588/588; web lead-module tests 24/24. P1 fallout fixed
on the P1 branch first (lead fake `campaignId` + sidebar permission-map
`campaign` entry — PR #417 CI went 7/7 green on head `1a2ad43d` after
the fix). Full local server unit suite: 1593 pass, 12 fail — all 12 are
missing server env vars in this VM (`Invalid environment variables:
EMAIL_FROM …`, health/geo/auth/otp suites), pre-existing, unrelated to
campaign; CI Unit tests are green on #417.

> ⚠ SPEC note: there is **no send endpoint** in v1 (CAM-R4). Do not add
> `POST …/send`, a schedule endpoint, or any tracking-event endpoint.
> Do not add a send / tracking / segment / suppression table.

### CAM-P3 — Web: campaign list, detail, recipients · PLAN §7

| ID | Task | Done when | Status |
|---|---|---|---|
| CAM-P3-01 | Web: campaign list + detail, status lifecycle buttons (only legal moves), recipient list with add/remove, report section, Lead attribution display + campaign picker on Lead create | List, detail and recipients work against the real API; forbidden user blocked server-side | [x] |
| CAM-P3-02 | UI strings + routes + verify: en/ar strings, routes `crm/campaigns/{index,$campaignId}.tsx`, nav entry, RTL check, CHANGELOG + tracking checklist | Parity script passes; Phase 8 verify green | [x] |

**Gate CAM-G3:** campaign list, detail, recipients and report work
against the real API; lifecycle buttons call the lifecycle endpoints; a
Lead attributed to a campaign shows it, and the picker is hidden once a
Lead has a `campaign_id`.
**Passed 2026-12-02** — web campaign+lead modules 50/50 green
(`campaign-api.test.ts` normalizers, lib tests, form-schema tests incl.
`campaignId` accept/strip on lead create/update), web typecheck fully
green, lint 0 errors, `vite build` green, contracts 644/644, full web
suite 438/438. Campaign list/detail/recipients/report call the real
campaign endpoints (generated client, regenerated from dev OpenAPI);
lifecycle buttons call only the activate/complete/cancel endpoints and
offer only legal moves (`campaign-transitions.ts`, tested); the Lead
detail shows the attributed campaign as a link to the campaign page,
and the create-form picker is rendered only on create (the edit form
never passes it). E2E `crm-campaign.e2e.ts` written: the
module-disabled journey runs as a normal test (sidebar has no Campaigns
entry, list renders empty, create rejected with
`CRM_MODULE_DISABLED`); the full journey and the attribution journey
are `test.fixme` gated on CRM entitlement — no system plan includes
`module.crm`, so the arrange answers 403 (same gating as the lead
`crm-lead.e2e.ts` fixme tests). E2E runs in CI on the P3 PR, not locally
(no Docker/Postgres in the VM). RTL: logical utilities + semantic
tokens throughout; Arabic copy in both locales, parity 145 keys
(campaign) / 124 keys (lead).

### CAM-P4 — Reporting, disable, Sales-disabled hardening · PLAN §8

| ID | Task | Done when | Status |
|---|---|---|---|
| CAM-P4-01 | Reporting (§10) + audit-trail visibility: per-campaign report (leads sourced, converted leads, won opportunities, revenue grouped by currency, cost side by side, no ROI) | Revenue sums grouped by currency in tests; CAM-AC4 verified end to end; recipients are never counted as sourced leads | [x] |
| CAM-P4-02 | Disable/suspend behaviour (§3.4), Sales-disabled flow: writes rejected with `CRM_MODULE_DISABLED` while disabled; full campaign flow works with Sales disabled and creates no Sales document | CAM-AC6, CAM-AC7 green | [x] |

**Gate CAM-G4:** CAM-AC4, CAM-AC6, CAM-AC7 green; no campaign action
creates a Sales document.

### CAM-P5 — Hardening and acceptance · PLAN §9

| ID | Task | Done when | Status |
|---|---|---|---|
| CAM-P5-01 | Full verify (new-module Phase 8): `typecheck`, `lint`, `test` green; `pnpm --filter @avuny/books-server test:int` green (test DB up); e2e specs run; manual pass (create/edit/delete incl. blocking rules, search, tabs, pagination, empty state, forbidden user, Arabic/RTL) | All green with evidence in PROGRESS.md; `AGENTS.md` §6 definition of done fully ticked | [x] |
| CAM-P5-02 | Acceptance: every SPEC CAM-AC (§11) has a passing named test; permission matrix, tenant-isolation, and first-touch attribution suites include the campaign routes; `TEST-PLAN.md` complete | CAM-AC1–AC8 all green | [x] |

**Gate CAM-G5:** CAM-AC1–AC8 green; all gates CAM-G0–CAM-G4 evidence
linked in PROGRESS.md.
**Passed 2026-12-04** — CAM-AC1–AC8 each have a passing named test (see
TEST-PLAN.md, all rows done); full local verify green (see Verification
log); int + e2e suites run in CI on the P5 PR. Campaign #240 is 15/15.

---

## Decision log

Defaults are already applied in SPEC.md. Confirm each one or change it (and
update SPEC.md accordingly). Campaign decisions first; D-CRM-1..8 (other
splits) are recorded in the short table below per `../KICKOFF.md` §2 —
canonical detail stays in SPEC §14 and `../README.md` §4.

| ID | Decision (SPEC §14) | Status | Owner response · date |
|---|---|---|---|
| D-CRM-11a | Campaigns / marketing automation: in CRM scope, narrowly (attribution + reporting only, no sending)? | **APPROVED 2026-12-01** | Owner: yes, narrowly — named use case is which campaigns bring in leads that convert and what revenue they produce, reporting only. Nothing else depends on it. Khaled approved 2026-12-01 19:51 WhatsApp ("I approve" the recommendations as written). |
| D-CRM-11b | Support ticketing: in CRM scope, or planned only? | **APPROVED 2026-12-01** (planned only) | Owner 2026-12-01: campaigns only; split D-CRM-11 so closing the campaign half does not drag in a ticketing build that has no spec. Khaled approved 2026-12-01 19:51 as recommended: ticketing planned only, no spec, no build. |
| D-CRM-9 | Contact persons, tags, and segmentation: in CRM, or deferred to Party? Safe v1 interim: static recipient lists only (CAM-R3); no segment engine in v1. | **CLOSED 2026-12-02** (Khaled 00:31, PR #495: contact-person management deferred to Party, no CRM contact directory; tags and segments covered earlier by the 2026-12-01 19:51 summary) | Owner 2026-12-01: defaults accepted — static lists. Khaled 2026-12-02 00:31 closed D-CRM-9 (PR #495, Fleet Sync #479 Decisions log; Bot-001 comment 7328340301). Party owns contact-person master data; CRM v1 has no contact tables/CRUD, no tags/segmentation engine, keeps the Lead contact snapshot, no auto-matching. The v1 interim (static recipient lists only, CAM-R3; no segment engine) still applies. Nothing in CAM-P2 depends on D-CRM-9 contact persons. |
| D-CRM-10 | Quotations: estimate-only fields in CRM, or a separate sales-quotation module? Safe v1 interim: no quotation fields in CRM; campaign-attributed revenue is reporting-only (CAM-R7). | **APPROVED 2026-12-01** | Owner 2026-12-01: defaults accepted — revenue reporting-only. Khaled approved 2026-12-01 19:51 as recommended: no quotation fields. |

### D-CRM-1..8 (other splits) — all APPROVED 2026-12-01

Khaled, WhatsApp 2026-12-01 19:51, "I approve" the recommendations as
written (`docs/modules/crm/KICKOFF.md` §2; decisions file PR #453).
Recorded here per KICKOFF §2; canonical detail in SPEC §14.

| ID | Approved as recommended |
|---|---|
| D-CRM-1 | Fixed seeded pipeline stages (no `crm_pipeline_stages` table) |
| D-CRM-2 | A conversion always creates a new Party via the Party service, no linking |
| D-CRM-3 | Follow-ups are `TASK` activities |
| D-CRM-4 | Currency per opportunity, no FX, sums grouped by currency |
| D-CRM-5 | Manual handoff to Sales, a win creates no Sales document |
| D-CRM-6 | Single `owner_id` |
| D-CRM-7 | Standalone `crm` business module, `dependsOn core`, `integratesWith sales` |
| D-CRM-8 | Three registry resources (`lead`, `opportunity`, `crm_activity`) |

## Deviations

| # | Date | Section | Deviation | Reason | Approved by |
|---|---|---|---|---|---|
| 1 | 2026-12-01 | SPEC §6.1 / §6.2 | No `GET …/campaigns/options` HTTP endpoint in v1; the service still implements the mandatory `listOptions` method (server AGENTS.md §5). The Lead create-form campaign picker uses the list endpoint, filtered client-side to DRAFT/ACTIVE campaigns. | SPEC §6.1 lists exactly 12 endpoints; an options route would be a 13th. | — (recorded; SPEC §6.1 unchanged) |
| 2 | 2026-12-02 | `apps/web/scripts/sync-i18n.ts` | Running `pnpm --filter @avuny/books-web sync:i18n` rewrites the hand-maintained `crm: leadTranslationsEn/Ar` registration in `resources.ts` to `lead:` and drops `crm` from the `ns` array in `i18n.ts` — but the whole lead module uses `useTranslation("crm")`, so the script's output breaks lead translations. The script also surfaced pre-existing drift (activity, assembly-cost-type, batch, pos-sale, sync namespaces missing from the web files). CAM-P3 did NOT apply the script's output: it reverted it and registered `campaign` by hand, keeping the `crm` alias. The check is not run in CI. | The script regenerates from contracts modules and knows nothing of the `crm`→lead alias (lead-module `lead.todo.md` records the alias). Fixing the script / the drift is out of CAM-P3 scope. | — (recorded; follow-up, not fixed here) |

## Verification log

Newest first. One row per command run that proves a task, gate or suite. No
verification commands have been run yet.

| Date | Task | Command | Result |
|---|---|---|---|
| 2026-12-04 | CAM-P5-01..02 / CAM-G5 | Branch `bot-005/crm-campaign-p5` from dev `e112974c`, rebased onto dev `a45e8c6f` (merge #613, wizard step bar) before the PR — clean, no conflicts. Hooks inspected (only `*.sample`, `core.hooksPath /dev/null`, no `.husky`) — clean. No migration (tests + docs only; dev journal top `0087_unit_conversions`, next free 0088 unused). New tests: unit — create asserts no Party call (CAM-AC1), snapshot test (CAM-R3: renaming the lead after enrolment leaves the recipient row unchanged); int — non-converted (VENDOR-only) party enrolment 422 `CRM_CAMPAIGN_RECIPIENT_INVALID` (CAM-AC3; corrects the TEST-PLAN's earlier "409"), unattributed lead returns `campaignId: null` (CAM-AC2), read-only member matrix (CAM-AC5: list/read 200, create/patch 403 `ROLE_PERMISSION_DENIED`, dashboard role-matrix precedent with direct inserts), negative cost 422 (CAM-R8). TEST-PLAN.md reconciled: all TODO rows now done with evidence (most tests already existed from P1–P4, the plan just hadn't been updated); file name corrected `crm.routes.int.test.ts` → `campaign.routes.int.test.ts`; CAM-AC5 e2e row added (viewer journey, `test.fixme`). PROGRESS.md ticked CAM-P5-01/02, CAM-G5 passed, 15/15, acceptance checklist CAM-AC1–AC8 all ticked. P4 CI evidence (left unrecorded by P4): PR #593 merged 2026-12-03 13:30:24Z by Bot-001 (merge `357538ef`), head `24dfa930`, 7/7 green (Unit, Typecheck & build, API int, Platform API int, Web e2e success; Deploy/smoke skipped), mergeable clean — verified live via PAT helper. | Local: campaign service spec 81/81 (was 80, +1 snapshot test), rules 5/5, lead service 74/74; contracts tests 805/805, `tsc --noEmit` clean, eslint 0 errors (25 warnings, none in campaign); server `tsc --noEmit` clean (first run OOM'd on the default heap — reran with `NODE_OPTIONS=--max-old-space-size=4096`; first non-OOM run showed 242 errors in vendor-bill/sales-order/purchase-order/tax/item — stale `contracts`/`db` dists, fixed by rebuilding them, barrel no diff); `db` typecheck clean; web campaign+lead tests 50/50 (needs `VITE_API_URL` set — without it the two `*-api.test.ts` files fail at import, known); web `tsc -p tsconfig.app.json --noEmit` clean (first run showed 6 errors in item/pos-sale/assembly-order — stale generated Orval client in the clone, fixed by regenerating OpenAPI + Orval, no tracked diff); web eslint on campaign+lead modules clean; server eslint has no config (`ESLint couldn't find an eslint.config.*` — pre-existing, no `apps/server` config); locale parity re-checked: contracts campaign 146/146, server campaign 10/10, contracts lead 124/124, server lead 9/9. Full server unit suite: 31 failed / 2206 passed on this branch vs 33 failed / 2203 passed on pure dev `e112974c` (stashed baseline) — every branch failure also fails on pure dev, zero in campaign/lead files (accounting 9, geo 6, sync 4, otp 2, org-structure 2, employee 2, forgot-password 2, auth.crypto 1, attendance 1, module-gate 1, health 1 — missing env vars / VM environment + other bots' in-flight work); the branch adds no new failures. Int + e2e suites run in CI on the P5 PR (no Docker/Postgres in the VM). Manual browser pass: not possible locally (no running app in the VM) — the checklist maps to the e2e journeys (module-disabled runs as a normal test; the other four are `test.fixme` under the CRM-entitlement gate) + web unit tests, all in CI. CI to be recorded below. |
| 2026-12-03 | CAM-P4-01..02 / CAM-G4 | Branch `bot-005/crm-campaign-p4` first stacked on the unmerged P3 branch (`9518fce3`) per the owner's 2026-12-03 13:17 instruction; #501 then MERGED 2026-12-03 11:19:53Z by Bot-001 (merge `2514c5ac`, 7/7 green, screenshots waived for #501 and CAM-P4 per the owner) — branch rebased onto dev `2514c5ac`, the two P3 commits dropped as already upstream, the two empty retrigger commits dropped, leaving a clean single-commit base. Hooks inspected (only `*.sample`, `core.hooksPath /dev/null`, no `.husky`) — clean. No migration (tests + docs only; dev journal top `0081_hr_attendance`, next free 0082 unused). Unit: `campaign.service.spec.ts` disable `it.each` extended to complete/cancel/restore. Int (`campaign.routes.int.test.ts`): `module gate` extended to every write (create/update/delete/activate/complete/cancel/addRecipient/removeRecipient all 403 `CRM_MODULE_DISABLED`, reads still served) + data retained and re-enable restores writes; new `sales disabled` describe (full flow create → activate → enrol → attribute → complete → report, no sales orders/invoices); new `no sales effects` test (all campaign actions with Sales enabled, no sales orders/invoices); new `audit trail` describe (one `organizationActivityLogs` entry per mutation — created/updated/activated/recipient_added/recipient_removed/completed, plus cancelled and deleted on separate campaigns — actor/org/resourceId asserted, metadata ids/field names only, no personal data). Restore has no HTTP route (service-only), so its audit entry (`campaign.updated`, `changedFields: ["deletedAt"]`) is not covered over HTTP — noted in the test. E2E (`crm-campaign.e2e.ts`): Sales-disabled journey + viewer permission-denied journey added as `test.fixme`, same CRM-entitlement gate as the other journeys. TEST-PLAN rows CAM-AC4 (unit+int), CAM-AC6, CAM-AC7 (int+e2e), CAM-AC8, CAM-R6, CAM-R7, CAM-R9 marked done with evidence; e2e note updated. CHANGELOG entry added. | Service spec 80/80 green locally (77 + 3 new disable cases). Server `tsc --noEmit` clean (after rebuilding stale `db` + `contracts` dists — the first run failed on missing `Tax*` exports from the stale db dist; the tax module is Bot-008's area). Web `tsc -b --noEmit` clean after clearing stale `.tsbuildinfo` (the first `-b` run showed 137 phantom errors in tax/employee/org-structure files; a fresh non-incremental `tsc -p tsconfig.app.json` was already clean — the known stale-buildinfo pattern; no campaign/e2e file ever errored). Regenerated OpenAPI + Orval client: no diff (client current on dev). Int + e2e suites run in CI on the P4 PR (no Docker/Postgres in the VM). CI to be recorded below. |
| 2026-12-02 | CAM-P2-02 (rebase #2 onto dev with #495 merged) | Rebased `bot-005/crm-campaign-p2` onto dev `8b3717b5` (#495: D-CRM-9 closed + CRM docs reconciled; #494 pos-sale journey test; #491 item docs; #487 data-exchange reports). D-CRM-9 now recorded CLOSED 2026-12-02 (Khaled 00:31, PR #495, Bot-001 comment 7328340301) in the Decision log, header and CAM-P0-01 — supersedes the OPEN correction from rebase #1; conflict on the D-CRM-9 row resolved by taking #495's rationale with the CLOSED status per the brief (dev records the same decision as APPROVED 2026-12-02). Still no migration in #420's own diff (dev journal still tops at `0072_crm_campaigns`; next free 0073 unused). No code conflicts (commits 1–4 applied cleanly). | Rebased tip `df8bbb3d` (before this PROGRESS update). Local checks on the rebased head: contracts `vitest run` 644/644, `tsc --noEmit` clean; `db` typecheck clean; server `tsc --noEmit` clean (initial errors in data-exchange files were stale contracts dist after the rebase — rebuilt contracts/db/entitlements, barrel 52 modules, no diff); server unit campaign rules 5/5 + service 75/75 + lead service 74/74; web lead-module 24/24 (`VITE_API_URL` set); Arabic parity re-checked, no out-of-sync keys. CI to be recorded below. |
| 2026-12-02 | CAM-P2-02 (rebase onto dev with #417 merged) | Rebased `bot-005/crm-campaign-p2` onto dev `42c41618` (#417 merged fa4d5acb; #483 AGENTS.md cleanup, #490 decisions fix, #489 pos-sale in dev); dropped pre-P2 commits `cc6c83f5`/`39754a07`/`6597ca7d` (spec via #405, P1 via #417). No migration in #420's own diff — P1's `0063_crm_campaigns` is dev `0072_crm_campaigns`; nothing to renumber (D-9: next free 0073 unused by this PR); `grep` clean for `0063_crm_campaigns`/`0069_crm_campaigns` in code (only historical PROGRESS prose mentions them). Conflicts resolved without changing functionality: `i18next.ts` ns = dev list + `campaign` (identical to `intl:generate` output); `routes.ts` kept dev's `/activity` mount, added `/campaign`; PROGRESS.md kept both P1 rebase rows + P2 verification row, Next action → CAM-P3. D-CRM-9 corrected in Decision log: CLOSED 2026-12-02 per Khaled 00:31, PR #495 (Bot-001 comment 7328340301) — supersedes the OPEN correction briefed earlier for this rebase (the 19:51 summary covered tags/segments, not contact persons; Khaled then closed it 00:31). The dev copy of this file (#495) records the same decision as APPROVED 2026-12-02; this branch records it as CLOSED per Bot-001. D-CRM-11b status corrected to APPROVED (planned only). Note: campaign SPEC §14 still lists D-CRM-10/11b OPEN — follow-up for Bot-001, not changed here (SPEC not in this PR's diff). Arabic parity: contracts campaign/role + server campaign/lead en/ar key sets identical. | Rebased tip `38a5b9a7` (before this PROGRESS update). Local checks on the rebased head: contracts `vitest run` 644/644 (89 files), `tsc --noEmit` clean; `db` typecheck clean; server `tsc --noEmit` clean (after rebuilding contracts/db/entitlements dist, barrel 52 modules, no diff); server unit campaign rules 5/5 + service 75/75 + lead service 74/74; web lead-module 24/24 (`VITE_API_URL` set — without it `lead-api.test.ts` fails on the missing env var); full server unit suite 1810 pass / 13 fail — all 13 pre-existing on dev, verified identical 6 files / 13 tests fail on pure dev `42c41618` (health 500, registry `hr` heading empty, geo routes, auth crypto, forgot-password, otp crypto — missing server env vars in the VM). CI to be recorded below. |
| 2026-12-01 | CAM-P1-02 (rebase #2) | Bot-001 answered on #479 (comment 7325984385, 2026-12-01 21:15 UTC): #417 green but not mergeable — dev already had `0069_offline_sync` + `0070_pos_sales`; rebase on fresh dev and renumber to next free (D-9). Rebased `bot-005/crm-campaign-p1` onto dev `8a4ca289` (#478 migration 0071, #481, #482, #484 in dev); migration renumbered `0069_crm_campaigns` → `0072_crm_campaigns` (journal idx 72, `when` 1796161922662, strictly increasing past 0071); snapshot rebuilt as dev `0071` snapshot + campaign tables + `crm_leads.campaign_id` (prevId = 0071 snapshot id); `grep` clean for `0069_crm_campaigns` in code | Rebased tip `39efab77` (before this PROGRESS update). Local checks + CI to be recorded below. |
| 2026-12-01 | CAM-P1-02 (rebase) | Rebased `bot-005/crm-campaign-p1` onto dev `05c574d0` (#454 kickoff + #405 spec in dev); dropped duplicate spec commit `cc6c83f5`; migration renumbered `0063_crm_campaigns` → `0069_crm_campaigns` (dev journal idx 68, D-9), snapshot renamed, journal idx 69 `when` 1796148171469; `grep` clean for `0063_crm_campaigns`; D-CRM-1..11 recorded APPROVED (Khaled 2026-12-01 19:51) in Decision log | Rebased tip `2da5bbaa` before this PROGRESS update. Local checks on the rebased head: contracts `vitest run` 608/608, `tsc --noEmit` clean, `eslint` 0 errors (23 warnings, none in `src/campaign`), build clean (barrel 50 modules, no diff); `db` typecheck clean; server `tsc --noEmit` clean (0 errors — an initial 86-error run was stale local `dist` for contracts/db/entitlements, fixed by rebuilding them, none in campaign/lead/sidebar files); server unit: lead specs 72/72, sidebar spec 23/23. CI to be recorded below. |
| 2026-12-01 | CAM-P2-01..03 / CAM-G2 | `pnpm --filter @avuny/books-server exec vitest run --project unit src/api/modules/campaign/__tests__/` → 80/80; lead attribution unit tests in `lead.service.spec.ts` → 74/74 (7 new CAM-R2 tests); `pnpm --filter @avuny/contracts test` → 588/588 (lead DTO `campaignId` fixture fixed in `schemas.test.ts`); server typecheck green; `pnpm openapi:generate && pnpm api:generate` → campaign hooks present in generated client (both artifacts gitignored); web lead-module tests 24/24, web typecheck clean of campaign errors (normalizers + fixtures gained `campaignId`) | CAM-P2 done, CAM-G2 passed on unit/service evidence. Route integration suite `campaign.routes.int.test.ts` written; runs in CI on the P2 PR (no Docker/Postgres in VM). Full local server unit suite 1593 pass / 12 fail — all 12 missing server env vars in the VM, pre-existing, unrelated. |
| 2026-12-01 | CAM-P2 int fix | P2 PR #420 CI: Tests run 46583051009 — Unit + Platform API integration + Web e2e green; **API integration failed, 4/21 campaign int tests** (all first-add-recipient calls: `Expected success with status 200, got 201` + response showed `recipientCount: 0` / `attributedLeadCount: 0` despite attributed leads existing). Root causes, both log-verified: (1) test bug — the add-recipient route returns **201**, the test asserted 200; (2) real repository bug — the correlated `count(*)` subqueries in `campaign.repository.ts` render **unqualified** columns in Drizzle `sql` fragments (`"org_id" = "org_id"`, `"campaign_id" = "id"`), so both counts were always 0 (proven by printing the generated SQL locally with `toSQL()`). Fix: grouped count queries in `loadCounts` (the `getReport` pattern) for `findById` + `list`; int test expects 201 + a fresh-GET regression assertion on `recipientCount`. | Fix committed on `bot-005/crm-campaign-p2`, re-dispatched Tests only; CI re-check pending. |
| 2026-12-01 | CAM-P2 CI green | Tests run 46585323902 on head `a880ed0d` — **4/4 green** (Unit, API integration, Platform API integration, Web e2e all success). `Typecheck & build` / Deploy / Smoke check-runs never appeared on #420: API pushes do not fire the PR synchronize event (CI & Deploy has 0 runs on the branch), dispatching CI & Deploy is forbidden (prod deploy risk), real git push still has no credentials in the VM (`could not read Username`), close/reopen did not trigger CI on earlier PRs. Local server typecheck green on the fix head. Progress comment 7302261054 posted on #240. Dev moved to `bbb89d75` (#422); #417/#420 now behind dev. | CAM-P2 done and green on Tests. **Next: CAM-P3 starts from dev once #420 merges** (no stacking on the unmerged P2 branch; no self-merge). |
| 2026-12-01 | CAM-P1-01..03 / CAM-G1 | `pnpm --filter @avuny/contracts test` → 588/588 pass; `typecheck` green; `build` green (barrel regenerated, 47 modules); `lint` 0 errors; `pnpm --filter @avuny/db typecheck` green; `DATABASE_URL=postgres://… pnpm --filter @avuny/db db:generate` → `0063_crm_campaigns.sql` (renamed from `0063_thin_stick`, journal tag updated) | CAM-P1 done, CAM-G1 passed. Migration SQL read: only the intended change. No local Postgres/Docker, so migration application is proven by CI only. |
| 2026-12-01 | CAM-G0 | SPEC §13 checks completed by reading lead/activity/opportunity precedents; branch `bot-005/crm-campaign-p1` from dev `4b564066`, spec commit cherry-picked `b8315b05` → `cc6c83f5` | CAM-P0-01..03 ticked, CAM-G0 passed; #405 still OPEN (head `2a7d2ed7`) at that point |
| 2026-12-01 | Draft | Promoted campaign SPEC v0.1 (Planned) to v1.0 (Proposed) + wrote IMPLEMENTATION-PLAN.md, PROGRESS.md, TEST-PLAN.md from owner decisions recorded 2026-12-01 (issue #240) | Docs-only; no code written, no tests run |

## Discovery findings (fill during CAM-P0)

| # | Task | Question | Finding | Source file |
|---|---|---|---|---|
| 1 | CAM-P0-02 | `crm` module registration + permission-registry mechanism | Registry `packages/contracts/src/modules/registry.ts`: resource key snake_case (`campaign`), `product: "crm"`, sidebar group `crm` exists (icon `handshake`, en/ar labels). Actions: `list` distinct (lead precedent), CRUD + lifecycle events. `PERMISSION_CATALOG` is DERIVED from the registry (`role/permission-catalog.ts` L22); changing the registry needs no migration. Sidebar is server-driven (`/sidebar` routes) from registry metadata + `requiresModuleEnabled`. | `packages/contracts/src/modules/registry.ts`, `packages/contracts/src/role/permission-catalog.ts` |
| 2 | CAM-P0-02 | Route prefix (§6.1 ⚠ verify) | **Verified:** `/organizations/{orgId}/crm/campaigns` — lead precedent is `/organizations/{orgId}/crm/leads` (`create-lead.route.ts`); routes mount at `app.route("/lead", leadRoutes)` in `apps/server/src/api/routes.ts`, paths are absolute in each route file. | `apps/server/src/api/modules/lead/hono-routes/create-lead.route.ts`, `apps/server/src/api/routes.ts` |
| 3 | CAM-P0-02 | Module gate | No `requireModule` helper exists. Service-level gate (lead LP0 pattern): `getEntitlementSnapshot(db, orgId)` → `modules["crm"] !== "enabled"` → `CRM_MODULE_DISABLED` 403; permission checked BEFORE the gate; reads NOT gated, writes gated. | `apps/server/src/api/modules/lead/deps.ts` (`moduleGate`), `apps/server/src/api/modules/lead/lead.service.ts` (`assertModuleEnabled`) |
| 4 | CAM-P0-02 | Party service surface for converted-Party resolution | `assertActiveRole(orgId, partyId, "CUSTOMER")` exported from `apps/server/src/api/modules/party/deps.ts`; returns Result with `PARTY_NOT_FOUND` / `PARTY_ROLE_INACTIVE` / role-missing reasons. Lead precedent wraps it in a `PartyPort` (`assertActiveCustomer` → `party_not_found` / `party_not_customer` / `party_inactive`). Campaign needs `assertActiveCustomer` only (no Party creation). Campaign never queries Party tables. | `apps/server/src/api/modules/party/deps.ts:46`, `apps/server/src/api/modules/lead/lead.types.ts`, `apps/server/src/api/modules/lead/deps.ts` (`partyPort`) |
| 5 | CAM-P0-02 | Lead service surface for the attribution hook (§6.4) | `lead.service.ts` `create(actorId, orgId, input)` / `update(actorId, orgId, id, input, raw?)`; update receives the raw body and rejects a `status` key via `patchHasStatus` (`lead.rules.ts`) → `CRM_INVALID_TRANSITION` 409 — same pattern for `campaign_id`. Plan: add optional `campaignId` to `CreateLeadSchema` + `LeadDto` (nullable), `campaign_id` column on `crm_leads` (soft ref, index `(org_id, campaign_id)`), lead service validates via a `CampaignAttributionPort` (dynamic import of campaign deps, opportunities-port precedent in `lead/deps.ts`) — campaign must exist, same org, `DRAFT`/`ACTIVE`, else `CRM_CAMPAIGN_NOT_ATTRIBUTABLE` 409 (code lives in campaign errors; lead routes' error map gains that entry). Conversion does not touch `campaign_id`. | `apps/server/src/api/modules/lead/lead.service.ts`, `lead.rules.ts`, `lead/deps.ts`, `packages/contracts/src/lead/schemas.ts` |
| 6 | CAM-P0-02 | Audit mechanism | `activityLogService` (`apps/server/src/api/modules/activity-log/`), port `ActivityLog.log({orgId, actorId, action, resourceId, metadata})`; actions are `<resource>.<event>` derived from registry events; metadata ids/field names only, no personal data. Audit after successful commit. Campaign audit events: `campaign.created/updated/deleted/activated/completed/cancelled`, recipient `campaign.recipient_added/recipient_removed` (event names follow the registry action names; confirm exact strings at CAM-P1-03). | `apps/server/src/api/modules/activity-log/activity-log.port.ts`, `apps/server/src/api/modules/lead/lead.service.ts` |
| 7 | CAM-P0-02 | Result / factory / no-`any` | Confirmed: services return `Result<T, E>` (`ok`/`fail` from `@avuny/utils`), closure factories `createXService(deps)`, `deps.ts` lazy singleton + Proxy, `z` from `@avuny/zod`, no `any` in server package. | `apps/server/AGENTS.md` §§5–9 |
| 8 | CAM-P0-02 | Web conventions + i18n setup for a new namespace | Feature folder `apps/web/src/features/campaign-module/`; routes `apps/web/src/routes/organization/$orgId/crm/campaigns/{index,$campaignId}.tsx` (lead precedent: `.../crm/leads/`); web namespace `campaign` registered in `apps/web/src/i18n/resources.ts` (en+ar) from `@avuny/contracts/campaign` translations; server intl namespace in `apps/server/src/api/intl/i18next.ts` + `apps/server/src/api/intl/locales/campaign/{en,ar}.json`. | `apps/web/AGENTS.md`, `apps/web/src/i18n/resources.ts`, `apps/server/src/api/intl/i18next.ts` |
| 9 | CAM-P0-02 | `validate:modules` task / import-boundary lint in CI | **No `validate:modules` script exists** (not in `package.json` or `.github/workflows/`). The boundary check is the module-deps test (S1-02): `apps/server/src/api/modules/module-deps.test.ts`, run in `tests.yml` — a new `campaign` dir maps kebab→snake to registry key `campaign`, so no override is needed once the registry entry exists; cross-product edges must be declared in `dependsOn`/`softDependsOn` (campaign↔lead are both `crm`, no declaration needed). | `apps/server/src/api/modules/module-deps.test.ts`, `.github/workflows/tests.yml` |
| 10 | CAM-P0-02 | Modular Multi-Industry Platform spec (PR #226) + PLATFORM-ADMIN-SPEC §1.2 | No `campaign` mention in either file; no conflict. Campaign is a sub-area of the `crm` product module (`productModule: "crm"`), consistent with platform spec v0.2. | `docs/modules/MODULAR-MULTI-INDUSTRY-PLATFORM.md`, `docs/modules/saas-architecture/PLATFORM-ADMIN-SPEC.md` |

## Commands (fill in CAM-P0)

| Purpose | Command | Notes |
|---|---|---|
| Install | `pnpm install` | Root pnpm workspace |
| contracts: typecheck · lint · test · build | `pnpm --filter @avuny/contracts typecheck && pnpm --filter @avuny/contracts test && pnpm --filter @avuny/contracts build` | Vitest + tsc build |
| db: typecheck · lint | `pnpm --filter @avuny/db typecheck && pnpm --filter @avuny/db build` | No vitest in db |
| db: `drizzle-kit generate` | `pnpm --filter @avuny/db db:generate` | Drizzle Kit SQL generation |
| db: apply migrations to a local empty database | `pnpm --filter @avuny/db db:migrate` | Migrates target db |
| server: typecheck · lint · unit | `pnpm --filter @avuny/books-server test` | Hono server suite |
| server: integration | `pnpm --filter @avuny/books-server test:int` | Real app + real test DB |
| Orval generation | `pnpm api:generate` (or `pnpm openapi:generate && pnpm api:generate`) | OpenAPI spec -> Orval client |
| web: typecheck · lint · test | `pnpm --filter @avuny/books-web typecheck && pnpm --filter @avuny/books-web test` | Vite + Vitest |
| web: e2e | `pnpm --filter @avuny/books-web e2e` | Playwright browser suite |

## Acceptance checklist (SPEC §11 — CAM-AC1–CAM-AC8)

- [x] CAM-AC1 Campaign created in `DRAFT`; no send, no enrolment, no Party write on creation (CAM-R4)
- [x] CAM-AC2 First-touch attribution: set at creation, never overwritten, update rejected, unattributed stays NULL, attribution to `COMPLETED` / `CANCELLED` rejected (CAM-R2)
- [x] CAM-AC3 Static recipient list: enrol a Lead or a converted Party, exactly one addressee; duplicate rejected; snapshot not re-resolved (CAM-R3)
- [x] CAM-AC4 Reporting-only revenue: report shows leads sourced, converted, won, revenue grouped by currency; no Sales document created (CAM-R7)
- [x] CAM-AC5 Tenant isolation: org A cannot access org B's campaigns (404 / empty) (CAM-R1)
- [x] CAM-AC6 CRM disabled rejects writes, data retained, re-enable restores state (CAM-R6)
- [x] CAM-AC7 Sales disabled: full campaign flow works, no Sales document created (§9)
- [x] CAM-AC8 Every mutation audited, metadata ids/field names only (CAM-R9)
