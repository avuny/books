# CAM-P3 TODO — Campaign web (Avuny-Bot-005)

Branch: `bot-005/crm-campaign-p3` · Base: dev `bcc1d87a` · Started: 2026-12-02

## Todo

## InProgress

## Done

- [x] 2026-12-02 01:52 — Read KICKOFF.md, IMPLEMENTATION-PLAN.md, PROGRESS.md, TEST-PLAN.md, SPEC §7; branch `bot-005/crm-campaign-p3` from fresh dev `bcc1d87a`; hooks inspected (only *.sample, core.hooksPath /dev/null, no .husky) — clean.
- [x] 2026-12-02 02:31 — Lead locale: `fields.campaign` en/ar (+ contracts rebuild + parity, 124 keys). Campaign locale: `recipients.kindLabel` + `recipients.kindPlaceholder` en/ar (145 keys, minified format preserved). Web i18n: `campaign` namespace registered in `resources.ts` (hand edit — `sync:i18n` would drop the hand-maintained `crm` alias; see PROGRESS Deviation 2).
- [x] 2026-12-02 02:31 — campaign-module: types + campaign-api (+ test); lib (labels, transitions, permissions, format-money) (+ tests); components (status badge); forms (form types/schema/copy, create/update form + containers, button, dialog, add-recipient form/dialog); list (columns, list, mobile card); details (view, container, report view, recipients view/container).
- [x] 2026-12-02 02:31 — Lead module: campaign picker on create form; attribution display on details (campaign name as link). Routes: `crm/campaigns/index` + `$campaignId`; routeTree regenerated; sidebar megaphone icon.
- [x] 2026-12-02 02:31 — E2E: `crm-campaign.e2e.ts` + api helpers (`createCampaign`, `listCampaigns`, `activateCampaign`, `completeCampaign`, `addCampaignRecipient`; `createLead` takes optional `campaignId`). Module-disabled journey runs as a normal test; full + attribution journeys `test.fixme` gated on CRM entitlement.
- [x] 2026-12-02 02:31 — CHANGELOG + PROGRESS (CAM-P3-01/02 ticked, CAM-G3 passed, 11/15, Next action → CAM-P4) + TEST-PLAN (web-unit + e2e rows updated to the actual tests) done.
- [x] 2026-12-02 02:31 — Verify: contracts tests 644/644; web campaign+lead modules 50/50; full web suite 438/438; web typecheck fully green; lint 0 errors; `vite build` green. Fixed along the way: missing `useListOrganizationUsers` import; add-recipient 201 returns the campaign DTO (not a recipient); stale local generated client (rebuilt db → openapi:generate → api:generate); stale node_modules (`pnpm install` — `@axe-core/playwright` had been missing).
