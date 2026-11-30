# Lead — contracts TODO (LP1 + LP4-01, issue #236)

Task overview: LP1 contracts + registry + DB for the CRM Lead resource
(SPEC `~/workspace/books-bot-005/crm-split/lead/SPEC.md` v0.1; gate LG1),
then LP4-01 report contracts (gate LG4). Branch: `bot-005/crm-lead-p4-p5`
(from `bot-005/crm-lead-p3` head bf56bd6f, PR #249 open, NOT merged).
LP0 verification already done by the coordinator — see "Decisions and
Notes". Do NOT merge, do NOT push to dev/main, do NOT create the PR
(coordinator does that).

## Pending

- [ ] LP1-02 follow-ups that belong to P2 (recorded here, not done in LP1):
  `sidebar.permission-map.ts` lead entry, SYSTEM_ROLES lead grants,
  server intl locales `apps/server/src/api/intl/locales/lead/`,
  web i18n registration of the `crm` namespace
- [ ] P2 server + P3 web (LP2-xx / LP3-xx) — out of scope for LP1

## In Progress

- (none — LP1 complete; pushed, see Verification)

## Completed

- [x] LP4-01 report contracts: `LeadConversionReportQuerySchema`
  (`from`/`to` YYYY-MM-DD with real-date + `from <= to` refines,
  optional `source`), `LeadConversionRateRowSchema` (rate `0..1 |
  null`), `LeadConversionReportSchema`, plus 2 schema tests — no new
  error codes, no locale changes (report needs none) — completed:
  2026-11-29 18:38, commit ec408583
- [x] LP1-01 contracts: `packages/contracts/src/lead/` (constants, errors,
  schemas, locales en/ar, tests, SPEC.md, barrel/exports via generate-barrel)
  — completed: 2026-11-29 19:05
- [x] LP1-02 registry: `crm` product module + `lead` resource in
  `packages/contracts/src/modules/`, role locale labels for `lead` /
  `qualify` / `convert` — completed: 2026-11-29 19:05

## Blocked

- (none)

## Decisions and Notes

- LP0 (coordinator, already done, used as-is): `crm` absent from
  PRODUCT_MODULE_KEYS; permission mechanism is text+seed, Party A2 pattern;
  qualify:lead / convert:lead CAN be registry actions with permission:true
  (sales_order confirm/close/cancel precedent); route prefix
  `/organizations/{orgId}/crm/leads…`; no requireModule helper exists (gate
  is service-level entitlement check, permission checked BEFORE entitlement,
  contrary to SPEC §6.1 — do NOT invent requireModule middleware in LP1);
  no validate:modules task / import-boundary lint exists (LG1 cites contracts
  tests + module-deps.test.ts instead).
- D-CRM-2, D-CRM-6, D-CRM-9 stay OPEN; SPEC safe v1 interims used
  (always create a new Party, single owner_id, no tags/contact persons).
- Registry field is `product`, NOT `productModule` (SPEC §8 / plan §5 say
  `productModule: 'crm'`) — deviation recorded here and in SPEC.md.
- Contracts module folder is `lead` (Party pattern: module name = registry
  resource `lead`); its locale namespace is `crm` (SPEC §7), registered as
  `crm: leadTranslationsEn/Ar` when the web/server register it (P2/P3).
- `list:lead` is a registry action (task instruction + SPEC §6.4 endpoint
  table). No other registry module defines a `list` action — `read` covers
  list+get elsewhere — so this is a deliberate first: the permission key
  `list:lead` is what the list/options endpoints check.
- `disqualify` / `reopen` are event-only registry actions (no permission):
  SPEC §6.4 maps both endpoints to `update:lead`; the events
  `lead.disqualified` / `lead.reopened` still need to exist for the audit log.
- No `CRM_LEAD_FORBIDDEN` code: SPEC §6.5 is the exhaustive canonical list
  and has no lead FORBIDDEN code; permission failures use the platform's
  shared forbidden handling. (Deviation from the contracts-module skill
  template, which says to always include `<MODULE>_FORBIDDEN`.)
- `UpdateLeadSchema` has no `status` field and is NOT `.strict()`: a status
  key is stripped by Zod, so LEAD-R7 (reject with CRM_INVALID_TRANSITION,
  409) MUST be enforced in the lead service (P2), which sees the raw body
  before parsing. Recorded in SPEC.md §D.
- `CreateLeadSchema.source` is optional with no default (null when omitted);
  no invented `OTHER` default.
- `LeadDtoSchema` includes `orgId` (contracts skill template shape; Party
  DTOs omit it — lead DTOs carry it because every lead operation is
  org-scoped and the DTO is the audit/list identity).
- Options query schema is named `LeadOptionsSchema` (task instruction) rather
  than the Party-style `LeadOptionListQuerySchema`.
- `crm` is NOT added to any system plan's `modules` list
  (`entitlement/system-plans.ts`): which plan entitles CRM is a commercial
  decision for the owner; the file itself says a module added later is added
  to plans by an admin in the configurator. `crm` is switchable + defaultOn
  false, so new orgs do not get it until entitled.
- SYSTEM_ROLES untouched in LP1: Administrator (`allow("*","*")`) and Viewer
  (`allow("*","read")`) already cover `lead`; Team-manager / Sales grants
  per SPEC §8 are a P2 (LP2-03) decision, unconfirmed at LP0.
- `sidebar.permission-map.ts` is server-side (`apps/server/...`): lead entry
  (`lead: "lead"`) is a P2 task — NOT edited in LP1.
- Server intl locales + web i18n registration of the `crm` namespace are
  P2/P3 work; LP1 only ships the contracts locale files.
- Migration: generated with drizzle-kit, never hand-edited; creates ONLY
  `crm_leads` (+ indexes/checks). No `crm_opportunities`,
  `crm_activities`, or `crm_pipeline_stages`.
- DB stores `status`/`source` as text + `ck_*` CHECKs built from the
  contracts constants (SPEC §5.2), NOT pgEnums — deliberate, per SPEC.
  `converted_party_id` is a plain uuid soft reference, NO FK to Party.

## Modified Files

- `packages/contracts/src/lead/constants.ts` (new)
- `packages/contracts/src/lead/errors.ts` (new)
- `packages/contracts/src/lead/schemas.ts` (new)
- `packages/contracts/src/lead/index.ts` (new)
- `packages/contracts/src/lead/locales/en.json` (new)
- `packages/contracts/src/lead/locales/ar.json` (new)
- `packages/contracts/src/lead/locales/index.ts` (new)
- `packages/contracts/src/lead/constants.test.ts` (new)
- `packages/contracts/src/lead/schemas.test.ts` (new)
- `packages/contracts/src/lead/locales.test.ts` (new)
- `packages/contracts/src/lead/SPEC.md` (new)
- `packages/contracts/src/lead/lead.todo.md` (new, this file)
- `packages/contracts/src/index.ts` (regenerated: `lead` export)
- `packages/contracts/package.json` (regenerated: `./lead` export)
- `packages/contracts/src/modules/product-modules.ts` (crm product module)
- `packages/contracts/src/modules/registry.ts` (crm sidebar group + lead resource)
- `packages/contracts/src/role/locales/en.json` (labels.resources.lead, labels.actions.qualify/convert)
- `packages/contracts/src/role/locales/ar.json` (same)

## Verification

- Locale parity (lead): `node .agents/skills/locales/scripts/
  check-locale-parity.mjs packages/contracts/src/lead/locales --errors
  packages/contracts/src/lead/errors.ts` → `OK (102 keys)` (2026-11-29).
- Locale parity (role, after LP1-02 labels): same script on
  `packages/contracts/src/role/locales` → `OK (124 keys)`.
- Contracts typecheck: `tsc --noEmit` (low-memory
  `NODE_OPTIONS=--max-old-space-size=1400`, binaries run directly from
  `node_modules/.bin` — `pnpm --filter` fails in this VM with EPERM chown
  on its preflight `pnpm install`; unrelated to the change) → exit 0.
- Contracts tests: `./node_modules/.bin/vitest run` → 61 files, 465 tests
  pass. One failure on first run: `entitlement/schemas.test.ts > accepts
  a resolved snapshot` — the snapshot fixture listed only the 8 old
  product modules; fixed by adding `crm` to the fixture (not by weakening
  the test), then full green.
- Contracts build: `tsx ./scripts/generate-barrel.ts && tsc -p
  tsconfig.build.json` → exit 0; `dist/lead/` emitted.
- Entitlements tests (adjacent, consume PRODUCT_MODULE_KEYS):
  `./node_modules/.bin/vitest run` in `packages/entitlements` → 5 files,
  53 tests pass.
- Server `module-deps.test.ts` (LG1-cited, checks the declared module
  graph against real imports): 4/4 pass.
- Server `sidebar.service.spec.ts`: initially CANNOT run green in this VM —
  failed at import resolution (`@avuny/utils`, then `@avuny/logger` dist
  missing) because the fresh clone was never built; pre-existing
  environment issue, not caused by this change. Resolved by building the
  workspace packages directly with tsc (turbo/pnpm builds fail in this VM:
  pnpm's preflight `pnpm install` EPERMs on chown — the sandbox blocks
  chown even for root). After building zod/logger/i18n/hono/entitlements:
  sidebar spec + module-deps.test.ts → 2 files, 22 tests pass.
- DB typecheck: `tsc --noEmit` in `packages/db` → exit 0.
- DB build: `tsc -p tsconfig.build.json` → exit 0.
- Migration: `DATABASE_URL=postgres://postgres:postgres@localhost:5432/
  books ./node_modules/.bin/drizzle-kit generate --name crm_leads` →
  `drizzle/0054_crm_leads.sql`; SQL read and verified: only `crm_leads`
  (+ org/owner FKs, 3 indexes, CHECKs). NOT applied locally: no local
  Postgres/Docker in this VM (`pg_isready`/`docker` not installed, no
  DATABASE_URL in env).
- Pushed: branch `bot-005/crm-lead-p1` via the GitHub git-data API
  (PAT helper `github_pat.py`; direct `git push` has no credentials in
  this VM — `fatal: could not read Username`). Remote commits: d5d5eece
  (LP1-01), 874ac378 (LP1-02), d26381db (LP1-03), d2b5376a (todo note).
  Local SHAs differ (da9181b/203ac5a/c34e1d1/5260b83) because the remote
  commits were created through the API; trees are identical (verified:
  `git diff HEAD origin/bot-005/crm-lead-p1` empty). No PR created —
  coordinator opens it.
- `pnpm install` needed first: pnpm was absent in this VM; installed
  pnpm@11.25.0 (repo-pinned) via `npm install -g --prefix ~/.npm-global
  pnpm@11.25.0`, then `pnpm install` (2m06s, exit 0).

## Next Steps

1. Finish LP1-03 (db table + migration + build/typecheck), commit it.
2. Run full LP1 verification (contracts typecheck/test/build, db
   typecheck/build, catalog tests), record results above.
3. Push branch `bot-005/crm-lead-p1`; return summary to the coordinator
   (no PR — coordinator opens it).
