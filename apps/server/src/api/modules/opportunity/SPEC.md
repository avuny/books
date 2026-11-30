# Opportunity (Deal) — Server Specification (CRM)

Canonical spec: `docs/modules/crm/deal/SPEC.md` (business behaviour,
frontend requirements, public API contract; on PR #231, not merged).
This file documents how the backend implements it and must not redefine
anything there. Where the two disagree, the docs SPEC wins unless a
deviation is recorded here and in `opportunity.todo.md`.

Status: implemented (DEAL-P2, issue #237, gate DEAL-G2) on branch
`bot-005/crm-deal-p2`. Web (P3) is planned, not implemented.

## A. Implementation overview

Backend responsibilities: org-scoped Deal CRUD + stage lifecycle,
RBAC, the `crm` module gate, audit-after-commit, the pipeline board
endpoint, and the link from Lead conversion. Opportunity code owns
`crm_opportunities` only; it never writes Sales/Inventory/Accounting
tables, and winning a deal creates no Sales document (SPEC §6.5).

Files (`apps/server/src/api/modules/opportunity/`):

| File | Responsibility |
|---|---|
| `opportunity.repository.ts` | Drizzle queries on `crm_opportunities` (org first, `deleted_at IS NULL` on every read, `for("no key update")` locks, `pipeline()`, `setPartyForLeadDeals`) |
| `opportunity.mapper.ts` | Row → `OpportunityDto` / `OpportunityListItemDto` (bigint amount → digit string; DB text stage cast to the contracts enum; CHECKs are the guarantee) |
| `opportunity.rules.ts` | Pure rules: transition table (DEAL-R5/R6), lost-reason, forbidden patch fields (DEAL-R2/R6), amount parsing (DEAL-R3), Party-error mapping |
| `opportunity.service.ts` | Closure factory `createOpportunityService`; permission → gate → rules → write → audit |
| `opportunity.types.ts` | Ports: `PermissionChecker`, `ActivityLog`, `ModuleGate`, `LeadPort`, `PartyPort`, `OpportunityLinkPort` |
| `opportunity.permissions.ts` | `OPPORTUNITY_PERMISSIONS` (`list/create/read/update/delete/win/lose:opportunity`; `advance`/`reopen` use `update:opportunity`) |
| `opportunity.errors.ts` / `opportunity.error-map.ts` | HTTP metadata per code; combined map incl. `ROLE_PERMISSION_DENIED` |
| `deps.ts` | Lazy singletons + proxies; wires the entitlement-snapshot gate, the Lead port and the Party port |
| `testing.ts` | In-memory repository + `Fake*` ports for unit tests |
| `hono-routes/` | One route file per endpoint, `index.ts`, `module-routes.types.ts`, `_shared.ts` |
| `opportunity.routes.int.test.ts` | Real app + real test DB (DEAL-P2-02) |
| `__tests__/` | Service + rules unit tests (fakes, no DB) |

## B. Endpoint implementation

Base path (as mounted): `/opportunity/organizations/{orgId}/crm/opportunities…`
(mount `/opportunity` in `apps/server/src/api/routes.ts`, Lead pattern).
All routes use `requireAuth`, call the service with `(user.id, orgId, …)`,
and return through `handleResult` with `moduleName: "opportunity"`.

| Operation | Endpoint | Service method | Permission |
|---|---|---|---|
| OPP-LIST | `GET …/crm/opportunities` | `list` | `list:opportunity` |
| OPP-OPTIONS | `GET …/crm/opportunities/options` | `listOptions` | `list:opportunity` |
| OPP-CREATE | `POST …/crm/opportunities` | `create` | `create:opportunity` |
| OPP-GET | `GET …/crm/opportunities/{opportunityId}` | `get` | `read:opportunity` |
| OPP-UPDATE | `PATCH …/crm/opportunities/{opportunityId}` | `update` | `update:opportunity` |
| OPP-ADVANCE | `POST …/crm/opportunities/{opportunityId}/advance` | `advance` | `update:opportunity` |
| OPP-WIN | `POST …/crm/opportunities/{opportunityId}/win` | `win` | `win:opportunity` |
| OPP-LOSE | `POST …/crm/opportunities/{opportunityId}/lose` | `lose` | `lose:opportunity` |
| OPP-REOPEN | `POST …/crm/opportunities/{opportunityId}/reopen` | `reopen` | `update:opportunity` |
| OPP-PIPELINE | `GET …/crm/pipeline` | `pipeline` | `list:opportunity` |

There is **no** `DELETE /crm/opportunities/{id}` route in v1 (SPEC §6.4
omits it; deviation 3 in the deal PROGRESS.md). The service `delete`
exists and is unit-tested, but no HTTP route exposes it.

`operationId`s are verb-first camelCase (`opportunityList`,
`createOpportunity`, `getOpportunity`, `advanceOpportunity`,
`winOpportunity`, `loseOpportunity`, `reopenOpportunity`,
`opportunityPipeline`, …) so Orval generates `useOpportunityList`,
`useCreateOpportunity`, … Validation failures are 422. The update route
passes the raw body (`c.req.json()`) alongside the validated body so the
service can enforce DEAL-R6/R2 on the keys Zod strips. A pre-validation
guard on the update route (after `requireAuth`, before the OpenAPI
route) also peeks at a clone of the raw JSON body and answers 409
`CRM_INVALID_TRANSITION` when the patch carries a `stage` or `leadId`
key — without it a stage-only PATCH died with 422 because the validator
strips the unknown keys before the handler runs. (Same pattern as
Lead's `update-lead.route.ts` LEAD-R7 guard.)

## C. Service and business logic

Service methods: `create/get/list/listOptions/update/delete` +
`advance/win/lose/reopen/pipeline` + `linkConvertedParty`. Every method
checks its permission first (collection-level, `resourceId: orgId`;
opportunity is not scopable), then — for writes only — the module gate
(`getModuleStates`, `crm !== "enabled"` → `CRM_MODULE_DISABLED` 403).
Reads are not gated (data stays readable while disabled; DEAL-AC6 only
requires writes to be rejected). This is the Lead order (permission
before gate), contrary to SPEC §6.1 / README rule 12 — deviation 2 in
the deal PROGRESS.md.

- **create** — stage always `PROSPECTING`; `leadId` must exist in the
  org (`CRM_LEAD_NOT_FOUND` 404); amount is a digit string of minor
  units, max 15 digits (`CRM_AMOUNT_INVALID` 422); `partyId` is
  inherited from `lead.convertedPartyId` when the lead is already
  converted. Audits `opportunity.created`.
- **get/list/listOptions** — soft-deleted rows invisible (get → 404);
  list filters `stage`/`ownerId`/`leadId`/`partyId`/`closeFrom`/
  `closeTo`/search (title), newest first; options are cursor-paginated
  `{ id, name }` with `name = title`.
- **update** — DEAL-R6/R2: any `stage` or `leadId` key in the raw patch
  → `CRM_INVALID_TRANSITION` 409. Null clears nullable fields. Audits
  `opportunity.updated` with `changedFields`.
- **delete** — soft-delete (`deleted_at`); a WON deal cannot be deleted
  (`CRM_INVALID_TRANSITION` 409). Audits `opportunity.deleted`.
  No HTTP route in v1 (see §B).
- **advance** — between open stages only, both directions; same stage
  → 409; from `WON`/`LOST` → 409. The route schema only accepts open
  stages, so advancing to `WON`/`LOST` is a 422 at the route layer.
  Audits `opportunity.advanced` with `{ from, to }`.
- **win** — from `NEGOTIATION` only (`CRM_INVALID_TRANSITION` 409);
  requires `party_id` (`CRM_WIN_REQUIRES_CONVERTED_PARTY` 409); the
  linked Party must still have an active `CUSTOMER` role, verified via
  the Party port under lock (missing → `CRM_PARTY_NOT_FOUND` 404,
  inactive → `CRM_PARTY_ROLE_NOT_ACTIVE` 422). Sets `WON` + `won_at`.
  Creates **no** Sales document (SPEC §6.5). Audits `opportunity.won`.
- **lose** — from `NEGOTIATION` only; blank reason →
  `CRM_LOST_REASON_REQUIRED` 422; stores the trimmed reason, sets
  `LOST` + `lost_at`. Audits `opportunity.lost`.
- **reopen** — from `LOST` only; clears `lost_reason`/`lost_at`, back
  to `NEGOTIATION`. `WON` is terminal and never reopens. Audits
  `opportunity.reopened`.
- **pipeline** — returns all non-deleted deals as `items` in stage
  order (newest first within a stage) plus per-stage summaries:
  `count` and `totals` grouped by currency, never mixed (DEAL-R3).
  No pagination in v1 (SPEC §10).
- **linkConvertedParty** — internal integration, no permission check of
  its own: sets `party_id` where null on all non-deleted deals of a
  lead. Called by Lead convert inside the conversion transaction,
  before the Lead is marked `CONVERTED` (a link failure leaves the Lead
  `QUALIFIED`/retryable). Lead's `countOpportunities` now really counts
  `crm_opportunities`, so a lead with deals cannot be deleted
  (`CRM_INVALID_TRANSITION` 409, SPEC §5.3).

Audit (DEAL-R8): after-commit via the ActivityLog port (`log`, no
`opts.tx`), same as Lead/Party. Metadata holds ids and field names
only — never personal data (DEAL-AC9).

Transactions (D1): `db.transaction` is a pass-through on Neon HTTP.
Writes are ordered so a failure midway is recoverable: Lead conversion
creates the Party, links deals, then marks the Lead — a failure before
the mark leaves the Lead `QUALIFIED`. Win re-checks the Party role
under lock before writing `WON`.

## D. Database responsibilities

Owned table: `crm_opportunities`
(`packages/db/src/schema/crm/crm-opportunities.ts`, migration `0055`).
`lead_id` is a composite FK `(org_id, lead_id)` → `crm_leads (org_id,
id)` (restrict); `party_id` is a plain uuid soft reference (no FK to
Party); `owner_id` FKs `users.id` (restrict). `stage` is text + a
`ck_crm_opportunity_stage` CHECK; `amount_minor` is bigint (`money()`)
with a non-negative CHECK; `currency_code` is `char(3)`. Indexes on
`(org, stage)`, `(org, lead)`, `(org, expected_close_date)`.
Repository methods accept an optional `Tx`.

## E. Implementation gaps

- No `DELETE` HTTP route in v1 (SPEC §6.4 omits it).
- No contracts `SPEC.md` for opportunity yet (Lead has
  `packages/contracts/src/lead/SPEC.md`); the canonical business spec
  is `docs/modules/crm/deal/SPEC.md` on PR #231.
- D-CRM-1 (pipeline stage resolution) is OPEN: DEAL-P2-03 is recorded
  as deferred, no code. D-CRM-4/5/6/10 also OPEN; the SPEC §14 safe v1
  interims are implemented.
- DEAL-AC6 (disable/re-enable) and DEAL-AC7 (Sales disabled) are P4
  (DEAL-P4-01/02); the gate mechanism exists, the end-to-end journeys
  are not yet tested.
- Web (P3) is not implemented; no `useOpportunityList`-style hooks are
  consumed yet (the client is regenerated in DEAL-P2-02).

## F. Backend acceptance criteria

- [x] DEAL-P2-01: service + repository + mapper + rules + unit tests
  green (DEAL-R2/R3/R5/R6, DEAL-AC9).
- [x] DEAL-P2-02: routes + RBAC + locales; OpenAPI + client
  regenerated; `opportunity.routes.int.test.ts` written (NOT run: no
  Docker/Postgres in this VM; the local `test:int` run needed an
  approval that timed out — CI is the verification path).
- [x] DEAL-P2-03: D-CRM-1 deferral recorded (no code).
- [ ] DEAL-G2: DEAL-AC1–AC5, DEAL-R6 green in CI.
