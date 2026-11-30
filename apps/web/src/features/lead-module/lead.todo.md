# Lead — web TODO (LP3, issue #236)

Task overview: LP3 web for the CRM Lead resource (gate LG3).
Branch: `bot-005/crm-lead-p3` (from `bot-005/crm-lead-p2` head 66710a88,
PR #246 open, NOT merged; LP1 PR #244, LP2 PR #246). LP1+LP2 done:
contracts `packages/contracts/src/lead/`, registry crm+lead, migration
0051, server `apps/server/src/api/modules/lead/` with 10 routes under
`/organizations/{orgId}/crm/leads`, Orval hooks generated
(`useLeadList`, `useCreateLead`, …) in gitignored `apps/web/src/api/`.
Companion files: `packages/contracts/src/lead/SPEC.md` (frontend §B),
`packages/contracts/src/lead/lead.todo.md` (LP1),
`apps/server/src/api/modules/lead/lead.todo.md` (LP2),
`~/workspace/books-bot-005/crm-split/lead/{SPEC,IMPLEMENTATION-PLAN,TEST-PLAN}.md`.
Do NOT merge, do NOT push to dev/main, do NOT create the PR (coordinator does that).

## Pending

- [ ] E2E main/convert journeys cannot run (and cannot pass) until CRM is
  entitled: no system plan includes `module.crm` (fresh orgs have crm
  `locked`), and no endpoint exists to enable a module per-org. The e2e
  spec writes those journeys as `test.fixme` with that reason; only the
  module-disabled journey runs. Owner decision needed (commercial: which
  plan entitles CRM). — Blocked: 2026-11-29
- [ ] LEAD-AC7 web branch: the Sales-disabled notice branch in
  `convert/convert-lead-dialog-view.tsx:98-104` has no rendered-component
  test (same @testing-library blocker as below). The preview builder is
  covered by `lib/lead-preview.test.ts`; the notice text keys exist in
  both locales (parity OK, 122 keys).

## LP5 (gate LG5, 2026-11-29)

Manual pass (LP5-01) — by CODE INSPECTION only; no browser run was
possible in this VM (no Playwright browsers), so nothing below is
claimed as run in the UI:

- [x] Create/edit/delete incl. blocking rules — inspected:
  `lib/lead-transitions.ts` (canQualify NEW/CONTACTED, canConvert
  QUALIFIED only), `details/lead-details.tsx:131,163` (actions shown
  only when allowed + permitted), server enforces every transition
  (70 unit tests pass). Not run in the browser.
- [x] Search — inspected: `list/lead-list.tsx:60,83,243-244`
  (`DataTableSearch` wired into the list query). Not run.
- [x] Status tabs — inspected: `list/lead-list.tsx:224`
  (`DataTableViewTabs`). Not run.
- [x] Pagination — inspected: `list/lead-list.tsx:64-65,77-81,98-104`
  (pageIndex/pageSize, step-back when deleting the last row of the
  last page). Not run.
- [x] Empty state — inspected: `list/lead-list.tsx:321-327`
  (`empty.title` / `empty.description` locale keys). Not run.
- [x] Forbidden user — inspected: `lib/lead-permissions.ts`
  (snapshot → canCreate/canUpdate/canDelete/canQualify/canConvert),
  `lib/lead-permissions.test.ts` passes; server 403s are covered by
  the int tests (written, not run). Not run in the browser.
- [x] Arabic/RTL — inspected: locale parity OK (122 keys, re-checked
  2026-11-29); `details/lead-details-view.tsx:169,183` renders
  email/phone as `<bdi dir="ltr" className="text-start">`; LP3 grep
  found no hard-coded strings / directional utilities. No new locale
  keys were added in LP4/LP5. Not run in the browser.

LP5-02 acceptance map: the full LEAD-AC1–AC8 table lives in
`apps/server/src/api/modules/lead/lead.todo.md` (server todo). Web
rows: LEAD-AC7 notice branch NOT verified (see Pending); all other
web behaviour is covered by the 24 lead-module unit tests + the full
web suite (63 files, 275 tests pass, 2026-11-29 18:48).

LP5-03: `docs/features/REGISTRY.md` crm/lead row added; CHANGELOG
Unreleased entry finalised (report + disable/Sales-disabled bullets);
no web code changed in LP4/LP5.

LP3 quick win NOT done: `dir="ltr"` on the lead-form email/phone
inputs. `InputField` (`@workspace/ui/blocks/form`) has no `dir` prop
and the task forbids refactoring it; the details view already uses
`<bdi dir="ltr">` for display. Adding a `dir` prop to the shared
`InputField` is a UI-kit change for another owner.

## In Progress

(none)

## Completed

- [x] LP3-01 web feature `apps/web/src/features/lead-module/` (list, details,
  create/edit dialog, disqualify dialog, delete confirm) + unit tests — completed: 2026-11-29 18:20
- [x] LP3-02 convert dialog (Party preview, no linking UI, Sales-disabled notice) — completed: 2026-11-29 18:30
- [x] LP3-03 strings/routes/verify: routes, nav entry, Arabic/RTL check,
  CHANGELOG.md Unreleased entry, e2e spec — completed: 2026-11-29 18:40
- [x] Contracts locale keys (20 new keys en/ar) + web `crm` i18n namespace
  registration — completed: 2026-11-29 18:20

## Blocked

- [ ] E2E main/convert journeys cannot run (and cannot pass) until CRM is
  entitled: no system plan includes `module.crm` (fresh orgs have crm
  `locked`), and no endpoint exists to enable a module per-org. The e2e
  spec writes those journeys as `test.fixme` with that reason; only the
  module-disabled journey runs. Owner decision needed (commercial: which
  plan entitles CRM). — Blocked: 2026-11-29
- [ ] No `@testing-library` in `apps/web` and no `*.test.tsx` exists anywhere
  in the web app (vitest runs pure-logic `.test.ts` only). TEST-PLAN's
  `lead-form.test.tsx` / `convert-dialog.test.tsx` (rendered component
  tests) cannot be written without adding the dependency (out of scope).
  Covered instead by pure-logic tests: form schema/mappers
  (`lead-form-schema.test.ts`), convert preview builder
  (`lead-preview.test.ts`), transitions (`lead-transitions.test.ts`),
  abilities (`lead-permissions.test.ts`), normalizers
  (`lead-api.test.ts`). — Blocked: 2026-11-29

## Decisions and Notes

- LP0 deviations (from task, MUST follow, do not redo):
  - D-CRM-2: always create a new Party via the Party service; NO linking UI
    in v1, no selecting an existing Party in the convert dialog.
  - D-CRM-6: single `owner_id` per Lead.
  - D-CRM-9: contact persons/tags/segmentation deferred to Party.
  - Sidebar: new sidebar group CRM with Lead as an option. The CRM group
    already exists in the contracts registry (LP1) and the web sidebar is
    fully server-driven (`useGetMySidebar`), so NO web-side sidebar
    registration is needed; LP3-03 only verifies the group + Lead option
    render. Deal and Activity are NOT added now.
- Lead routes are `/organizations/{orgId}/crm/leads` (list) and
  `/organizations/{orgId}/crm/leads/{id}` (detail) — registry sidebar path
  is `/crm/leads` (org-relative).
- Copy lives in the `crm` namespace (`packages/contracts/src/lead/locales/`,
  en/ar in parity). LP3 adds the keys the web needs that LP1 did not have
  (convert preview/sales notes, details section titles, list filters,
  unknown-owner fallback) and rebuilds `@avuny/contracts` so the web's
  `dist` import sees them.
- `useTranslation("crm")` — the web namespace is `crm`, not `lead`
  (contracts module folder is `lead`, namespace is `crm`).
- No activity-log read endpoint exists for the web (only the admin list),
  so the detail "status timeline" is built from the Lead DTO itself
  (created/current status/disqualified reason/converted party). A full
  audit timeline awaits a read endpoint (activity split). Recorded as a
  gap, not hidden.
- Sales-enabled detection for the convert dialog: there is NO module-state
  endpoint in the web API, so `useSalesEnabled` derives it from
  `useGetMySidebar` (a `sales` heading is present only when the sales
  module is enabled AND the user holds at least one sales permission).
  Limitation: a user with `convert:lead` but no sales permission sees the
  degraded notice even when Sales is enabled. Cosmetic only; the server
  still enforces everything. If a module-state endpoint lands, replace
  this derivation.
- Owner picker: no member options endpoint exists, so `useMemberOptions`
  builds an `AsyncOptionsSource` over offset-paginated
  `listOrganizationUsers` (active members, id = `userId`, name =
  `username`). The list owner/source filters use plain `Select` controls
  (owner options = first 100 active members; source = `LEAD_SOURCES`).
- Owner display name in list/details columns comes from the same member
  list; unknown/missing owners fall back to the `table.unknownOwner`
  locale string.
- Delete is soft-delete; the "rejected when the Lead has Opportunities"
  rule cannot trigger yet (`crm_opportunities` does not exist, deal split
  owns it) — the server enforces it when Opportunities land.
- `pnpm` is not on PATH in this VM (LP1 preflight EPERM seen before):
  run `node_modules/.bin/*` binaries directly
  (`apps/web/node_modules/.bin/{vitest,tsc,eslint,vite,orval}`,
  `packages/contracts/node_modules/.bin/tsc` etc.).
  `routeTree.gen.ts` is TRACKED in git: regenerate with the TanStack
  router generator after adding route files (via the vite plugin on a
  `vite build`, or the `@tanstack/router-generator` package API).
- e2e `copy()` reads `packages/contracts/src/<folder>/locales/en.json`,
  so the lead spec uses `copy("lead")` (folder name), not `copy("crm")`.
- Nav entry verified by code inspection (LP3-03): the sidebar seed
  derives SIDEBAR_TREE from the contracts registry, which has the `crm`
  group + Lead option (`/crm/leads`), the server permission-map has
  `lead: "lead"`, and the web sidebar renders server-provided headings
  generically — so the CRM group + Lead render with no web-side
  registration. Whether it renders for a given org still depends on CRM
  being entitled (same commercial decision as the e2e blocker).
- `sync:i18n:check` fails and must NOT be "fixed" by running the script:
  it was already failing at base 66710a88 (30 ns entries vs 33 contract
  modules — `dashboard` and `inventory-costing` unregistered), and its
  model assumes namespace == contracts folder slug, so it would rename
  the spec-backed `crm` namespace (`packages/contracts/src/lead/SPEC.md`
  documents namespace `crm`) to `lead`. The script needs a
  slug→namespace override for lead→crm; dashboard/inventory-costing
  registration is pre-existing drift for another owner.
- E2E spec `crm-lead.e2e.ts`: 1 normal test (module-disabled journey)
  + 4 `test.fixme` (main journey, convert flow, convert with Sales
  disabled, viewer permission-denied). The invite/accept arrange in the
  viewer test is unrun — verify it when the fixme is lifted.

## Modified Files

- `packages/contracts/src/lead/locales/{en,ar}.json` — 20 new keys:
  convert preview/sales notes, details titles, list filters, unknown owner.
  Parity check OK (122 keys).
- `apps/web/src/i18n/resources.ts`, `apps/web/src/i18n/i18n.ts` —
  registered the `crm` namespace (lead contracts locales).
- `apps/web/src/features/lead-module/` (new) — `types.ts`, `lead-api.ts`
  (+ test), `lib/` (transitions, permissions, preview, labels),
  `components/` (status badge), `forms/` (shared lead form, create/update
  containers, disqualify dialog, button/dialog), `list/` (columns, mobile
  card, list container), `details/` (pure view + container), `index.ts`
  barrel. Convert dialog (`convert/`) lands in the LP3-02 commit.
- `apps/web/src/features/lead-module/lead.todo.md` — this file.
- LP3-03: routes `apps/web/src/routes/organization/$orgId/crm/leads/
  {index.tsx,$leadId.tsx}` (thin wrappers; list → details → back;
  convert success navigates to `/organization/$orgId/customers/$partyId`),
  regenerated `apps/web/src/routeTree.gen.ts` (+44 lines, via
  `vite build`), `CHANGELOG.md` Unreleased entry, e2e spec
  `apps/web/e2e/specs/crm-lead.e2e.ts` + helpers in
  `apps/web/e2e/support/api.ts` (`createOrganization`, `listLeads`,
  `createLead`, `qualifyLead`, `convertLead`, `getViewerRoleId`,
  `inviteMember`, `acceptInvitation`; `registerAccount` takes an
  optional identifier for an invitee).

## Verification

- Web vitest (lead-module, `VITE_API_URL=http://localhost:3000`): 5 files,
  24 tests passed (2026-11-29 18:19).
- Web typecheck (`apps/web/node_modules/.bin/tsc -b --noEmit`): clean
  (2026-11-29 18:19). Fixed along the way: zodResolver input-shape
  mismatch (form schema rewritten with plain-string inputs +
  blank→null/undefined transforms, same contract bounds), Radix Select
  `onValueChange` value can be `null`.
- Web lint (`apps/web/node_modules/.bin/eslint src/features/lead-module/
  src/i18n/`): clean (2026-11-29 18:19).
- LP3-02 verify (2026-11-29 18:24): typecheck clean, lint clean, vitest
  lead-module 24 passed — after wiring Convert into lead details.
- LP3-03 verify (2026-11-29 18:35): typecheck clean (covers `e2e/`),
  lint clean (routes + lead-module + e2e spec + api helpers), full web
  vitest 63 files / 275 tests passed, locale parity OK (122 keys),
  `vite build` exit 0 (routeTree regenerated).
- RTL/hard-coded-string grep (2026-11-29 18:35): no directional
  utilities, no hard-coded JSX text, no `useTranslation`/`@/api`/
  navigation in pure views.
- Locale parity: `check-locale-parity.mjs packages/contracts/src/lead/locales`
  → OK (122 keys).
- Contracts rebuilt (`tsx ./scripts/generate-barrel.ts && tsc -p
  tsconfig.build.json`): exit 0, no barrel diff.
- NOT run: e2e (no Playwright browsers/Docker in this VM — see Blocked);
  server integration tests (no test DB).
- `sync:i18n:check` FAILS — pre-existing drift plus a mapping gap, see
  Decisions. Do NOT run `sync:i18n` in write mode: it would rename the
  spec-backed `crm` namespace to `lead` and break the feature.

## Next Steps

1. Push `bot-005/crm-lead-p4-p5` via the PAT git-data API (adapt
   `/tmp/push-lead-p3.py`); verify remote SHAs/trees after push.
2. Return branch/commits to the coordinator for the PR (refs #236).
   Do NOT create the PR, do NOT merge.
3. E2E needs a plan that entitles `module.crm` + Playwright browsers
   before the 4 `test.fixme` can be lifted (owner decision, LP3
   blocker, unchanged).
