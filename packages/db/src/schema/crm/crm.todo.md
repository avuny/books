# Lead — db TODO (LP1-03, issue #236)

Task overview: `crm_leads` table + migration (SPEC §5). Branch
`bot-005/crm-lead-p1`. Companion file:
`packages/contracts/src/lead/lead.todo.md` (LP1-01/LP1-02 record).

## Pending

- [ ] Apply the migration to a local empty Postgres and re-verify (only
  generated, not applied — no local Postgres/Docker in this VM; see
  Verification)

## In Progress

- (none — LP1 complete; pushed, see Verification)

## Completed

- [x] LP1-03 DB: `crm_leads` table + migration — completed: 2026-11-29 19:05

## Completed

- [x] `packages/db/src/schema/crm/crm-leads.ts` — table per SPEC §5.1
  (see Decisions) — completed: 2026-11-29 19:05
- [x] `packages/db/src/schema/crm/relations.ts` + `index.ts` — completed: 2026-11-29 19:05
- [x] Schema barrel regenerated (`crm` export) — completed: 2026-11-29 19:06
- [x] Migration `drizzle/0054_crm_leads.sql` generated, SQL read and
  verified (only `crm_leads`) — completed: 2026-11-29 19:07
- [x] DB typecheck + build green — completed: 2026-11-29 19:07

## Blocked

- (none)

## Decisions and Notes

- Table `crm_leads`, domain folder `packages/db/src/schema/crm/` (domain
  folder per db AGENTS.md layout; SPEC §5 calls it `crm/`).
- `status` / `source` are text + `ck_crm_lead_status` /
  `ck_crm_lead_source` CHECKs built from the contracts constants
  (SPEC §5.2), NOT pgEnums. IN-lists inlined via `sql.raw` from the
  constants (billing/subscriptions.ts precedent).
- `converted_party_id` is a plain uuid soft reference, NO FK to Party
  (SPEC §5.1). No relation to parties in relations.ts.
- `owner_id` FKs the global `users.id` with `onDelete: "restrict"`
  (export-jobs `createdBy` precedent); org membership is service-enforced.
- `ux_crm_lead_org_id` (org_id, id) composite unique is the FK target for
  future CRM children (opportunities, activities).
- Indexes: `ix_crm_lead_org_status`, `ix_crm_lead_org_owner`,
  `ix_crm_lead_org_created` (SPEC §5.1).
- Length CHECKs use the contracts constants with `ck_crm_lead_*` names.
- Migration generated with drizzle-kit, never hand-edited; creates ONLY
  `crm_leads` (+ indexes/checks). No `crm_opportunities`,
  `crm_activities`, or `crm_pipeline_stages`.
- No local Postgres available in this VM (checked: no DATABASE_URL, no
  docker daemon for the test compose) — migration generated but NOT
  applied locally; recorded here per the task instruction.
- `role_permissions` stores resource/action as plain text, so the LP1-02
  registry change needs no DB migration for permissions.

## Modified Files

- `packages/db/src/schema/crm/crm-leads.ts` (new)
- `packages/db/src/schema/crm/relations.ts` (new)
- `packages/db/src/schema/crm/index.ts` (new)
- `packages/db/src/schema/crm/crm.todo.md` (new, this file)
- `packages/db/src/schema/index.ts` (regenerated: `crm` export)
- `packages/db/drizzle/0054_*` + `meta/_journal.json` + snapshots (generated)

## Verification

- Schema barrel: `tsx ./scripts/generate-schema-barrel.ts` → `crm` export
  added (16 modules).
- DB typecheck: `tsc --noEmit` (low-memory, binaries run directly from
  `node_modules/.bin` — `pnpm --filter` fails in this VM with EPERM chown
  on its preflight `pnpm install`) → exit 0.
- DB build: `tsc -p tsconfig.build.json` → exit 0.
- Migration: `DATABASE_URL=postgres://postgres:postgres@localhost:5432/
  books ./node_modules/.bin/drizzle-kit generate --name crm_leads` →
  `drizzle/0054_crm_leads.sql` + `meta/0054_snapshot.json` + journal idx 54
  54. SQL read in full: creates ONLY `crm_leads` (columns per SPEC §5.1),
  FKs to `organizations(id)` and `users(id)` (both restrict), indexes
  `ix_crm_lead_org_status` / `ix_crm_lead_org_owner` /
  `ix_crm_lead_org_created`, CHECKs `ck_crm_lead_status` /
  `ck_crm_lead_source` / `ck_crm_lead_*_len`. No `crm_opportunities`,
  `crm_activities`, or `crm_pipeline_stages`. Generated SQL never
  hand-edited.
- Renumber note (rebase onto dev 2026-11-29): dev had since landed
  0051_provider_events, so the migration was regenerated as 0054. The
  journal entry keeps the ORIGINAL `when` 1795972070920 from 0051 on
  purpose: drizzle-kit migrate applies a migration iff its journal `when`
  is greater than the max `created_at` in `drizzle.__drizzle_migrations`,
  and production already applied this exact SQL as 0051 (deploy run
  46314080640, newest applied 1795972070920). A fresh `when` made migrate
  re-run `CREATE TABLE crm_leads` and fail with 42P07 (deploy run
  46317649515). With the original `when`, production skips it (already
  applied) while a fresh database still applies it in journal order.
  The 0054 `when` is therefore older than 0053's — intentional, do not
  "fix" by regenerating.
- NOT applied locally: no local Postgres/Docker in this VM
  (`pg_isready`/`psql`/`docker` binaries absent, no DATABASE_URL in env);
  the DATABASE_URL above was a dummy for generate only (generate does not
  connect). The migration must be applied by CI / the deploy flow.
  Leftover: apply + verify on a real Postgres before merge (reviewer/CI).
- Pushed: branch `bot-005/crm-lead-p1` via the GitHub git-data API
  (PAT helper; direct `git push` has no credentials in this VM).
  Remote commits: d5d5eece (LP1-01), 874ac378 (LP1-02), d26381db
  (LP1-03), d2b5376a (todo note). Verified: `git diff HEAD
  origin/bot-005/crm-lead-p1` is empty (identical trees).

## Next Steps

1. Regenerate schema barrel, build contracts, build + typecheck db,
   generate the migration, read the SQL.
2. Commit LP1-03, run full LP1 verification, update this file.
3. Push branch; return summary to the coordinator (no PR).

---

## DEAL-P1-02 — `crm_opportunities` (issue #237, 2026-11-30)

- [x] `packages/db/src/schema/crm/crm-opportunities.ts` — table per
  deal SPEC §5: composite FK `(org_id, lead_id)` → `crm_leads`
  (restrict), `party_id` soft ref (no FK), `owner_id` FK users
  (restrict), `amount_minor` bigint via `money()` default 0,
  `currency_code` char(3) via `currency()`, stage text default
  PROSPECTING + CHECK from the contracts constants,
  `expected_close_date` date string mode, `lost_reason`, `won_at` /
  `lost_at` timestamptz, timestamps + softDelete; indexes
  `(org,stage)` / `(org,lead)` / `(org,expected_close_date)`; CHECKs
  for stage, non-negative amount, title/lost-reason length.
  `relations.ts` gained `crmOpportunitiesRelations` (one→crmLeads);
  barrel updated — completed: 2026-11-30
- [x] Migration `drizzle/0055_crm_opportunities.sql` generated via
  drizzle-kit (renamed from auto `0055_stiff_jack_flag`, journal tag
  updated to match); SQL read in full — creates ONLY
  `crm_opportunities`. NOT applied locally (no Postgres/Docker in
  this VM); do NOT rename 0054, do not hand-edit SQL — completed:
  2026-11-30
- [ ] Apply the migration to a local empty Postgres and re-verify
  (only generated, not applied — no local Postgres/Docker in this
  VM; CI / the deploy flow applies it).
