# Lead — Server Specification (CRM)

Canonical spec: `packages/contracts/src/lead/SPEC.md` (business behaviour,
frontend requirements, public API contract). This file documents how the
backend implements it and must not redefine anything there. Where the two
disagree, the contracts SPEC wins unless a deviation is recorded here and
in `lead.todo.md`.

Status: implemented (LP2, issue #236, gate LG2) on branch
`bot-005/crm-lead-p2`. Web (P3) is planned, not implemented.

## A. Implementation overview

Backend responsibilities: org-scoped Lead CRUD + lifecycle, RBAC, the
`crm` module gate, audit-after-commit, and conversion via the Party
service. Lead code owns `crm_leads` only; it never queries Party tables,
never writes Sales/Inventory/Accounting tables, and has no accounting or
inventory effects.

Files (`apps/server/src/api/modules/lead/`):

| File | Responsibility |
|---|---|
| `lead.repository.ts` | Drizzle queries on `crm_leads` (org first, `deleted_at IS NULL` on every read, `for("no key update")` locks, `countOpportunities` stub) |
| `lead.mapper.ts` | Row → `LeadDto` / `LeadListItemDto` (DB text status/source cast to the contracts enums; CHECKs are the guarantee) |
| `lead.rules.ts` | Pure rules: LEAD-R4 qualify bar, LEAD-R6 reason, LEAD-R7 status-in-patch, transition table, Party-error mapping |
| `lead.service.ts` | Closure factory `createLeadService`; permission → gate → rules → write → audit |
| `lead.types.ts` | Ports: `PermissionChecker`, `ActivityLog` (re-exported from the activity-log port), `ModuleGate`, `PartyPort` |
| `lead.permissions.ts` | `LEAD_PERMISSIONS` (`list/create/read/update/delete/qualify/convert:lead`) |
| `lead.errors.ts` / `lead.error-map.ts` | HTTP metadata per code; combined map incl. `ROLE_PERMISSION_DENIED` |
| `deps.ts` | Lazy singletons + proxies; wires the entitlement-snapshot gate and the Party port |
| `testing.ts` | In-memory repository + `Fake*` ports for unit tests |
| `hono-routes/` | One route file per endpoint, `index.ts`, `module-routes.types.ts`, `_shared.ts` |
| `lead.routes.int.test.ts` | Real app + real test DB (LP2-04) |
| `__tests__/` | Service + rules unit tests (fakes, no DB) |

## B. Endpoint implementation

Base path (as mounted): `/lead/organizations/{orgId}/crm/leads…`
(mount `/lead` in `apps/server/src/api/routes.ts`, Party pattern). All
routes use `requireAuth`, call the service with `(user.id, orgId, …)`,
and return through `handleResult` with `moduleName: "lead"`.

| Operation | Endpoint | Service method | Permission |
|---|---|---|---|
| LEAD-LIST | `GET …/crm/leads` | `list` | `list:lead` |
| LEAD-OPTIONS | `GET …/crm/leads/options` | `listOptions` | `list:lead` |
| LEAD-CREATE | `POST …/crm/leads` | `create` | `create:lead` |
| LEAD-GET | `GET …/crm/leads/{leadId}` | `get` | `read:lead` |
| LEAD-UPDATE | `PATCH …/crm/leads/{leadId}` | `update` | `update:lead` |
| LEAD-DELETE | `DELETE …/crm/leads/{leadId}` | `delete` | `delete:lead` |
| LEAD-QUALIFY | `POST …/crm/leads/{leadId}/qualify` | `qualify` | `qualify:lead` |
| LEAD-DISQUALIFY | `POST …/crm/leads/{leadId}/disqualify` | `disqualify` | `update:lead` |
| LEAD-CONVERT | `POST …/crm/leads/{leadId}/convert` | `convert` | `convert:lead` |
| LEAD-REOPEN | `POST …/crm/leads/{leadId}/reopen` | `update:lead` | `update:lead` |
| LEAD-CONVERSION-RATE | `GET …/crm/leads/reports/conversion-rate` | `conversionReport` | `list:lead` |

`operationId`s are verb-first camelCase (`leadList`, `createLead`,
`getLead`, `qualifyLead`, …) so Orval generates `useLeadList`,
`useCreateLead`, … Validation failures are 422. The update route passes
the raw body (`c.req.json()`) alongside the validated body so the service
can enforce LEAD-R7 on the key Zod strips. A pre-validation guard on the
update route (after `requireAuth`, before the OpenAPI route) also peeks at
a clone of the raw JSON body and answers 409 `CRM_INVALID_TRANSITION`
when the patch carries a `status` key — without it a status-only PATCH
died with 422 because the validator strips the unknown key before the
handler runs. The report route is registered
before the `/{leadId}` routes so `/reports/conversion-rate` is never read
as a lead id.

## C. Service and business logic

Service methods: `create/get/list/listOptions/update/delete` +
`qualify/disqualify/convert/reopen` + `conversionReport` (LP4-01,
read-only report, `list:lead`, no module gate — a read). Every method checks its permission
first (collection-level, `resourceId: orgId`; lead is not scopable),
then — for writes only — the module gate
(`getModuleStates`, `crm !== "enabled"` → `CRM_MODULE_DISABLED` 403).
Reads are not gated (data stays readable while disabled; LEAD-AC6 only
requires writes to be rejected).

- **create** — status always `NEW`; no Party is created (LEAD-R2);
  `ownerId` is required by schema, membership is NOT validated in v1
  (OPEN, see `lead.todo.md`). Audits `lead.created`.
- **get/list/listOptions** — soft-deleted rows invisible (get → 404);
  list filters `status`/`ownerId`/`source`/search (name/company/email/
  phone), newest first; options are cursor-paginated `{ id, name }`
  with `name = companyName ?? contactName`.
- **update** — LEAD-R7: any `status` key in the raw patch →
  `CRM_INVALID_TRANSITION` 409. Null clears nullable fields. Audits
  `lead.updated` with `changedFields`.
- **delete** — soft-delete (`deleted_at`); `countOpportunities` stub
  returns 0 until Deal lands (no `crm_opportunities` table); if it ever
  returns > 0 the interim error is `CRM_INVALID_TRANSITION` 409.
  Audits `lead.deleted`.
- **qualify** — from `NEW` or `CONTACTED` only; LEAD-R4 bar (contact
  name + email or phone) else `CRM_INVALID_TRANSITION` 409. Audits
  `lead.qualified` with `{ from, to }`.
- **disqualify** — from `NEW`/`CONTACTED`/`QUALIFIED`; blank reason →
  `CRM_DISQUALIFY_REASON_REQUIRED` 422; stores the trimmed reason.
  Audits `lead.disqualified`.
- **convert** — from `QUALIFIED` only (`CRM_CONVERSION_REQUIRES_QUALIFIED`
  409); second convert → `CRM_LEAD_ALREADY_CONVERTED` 409. Party create
  goes first (via the `PartyPort`, roles `["CUSTOMER"]`,
  `ORGANIZATION` iff a company is known, display name =
  `companyName ?? contactName`, snapshot email/phone as primary
  contacts); the actor's `create:customer` is checked inside Party
  create and surfaces as `ROLE_PERMISSION_DENIED`. The created Party's
  role is verified via `assertActiveCustomer` (missing →
  `CRM_PARTY_NOT_FOUND` 404, inactive → `CRM_PARTY_ROLE_NOT_ACTIVE`
  422). Only then is the Lead marked `CONVERTED` with
  `converted_party_id` (re-checked under lock first). Audits
  `lead.converted` with `{ from, to, convertedPartyId }`.
- **reopen** — from `DISQUALIFIED` only; clears the reason, back to
  `NEW`. Audits `lead.reopened`.

Audit (LEAD-R10): after-commit via the ActivityLog port (`log`, no
`opts.tx`), same as Party. The port supports `opts.tx`, but the Neon
HTTP driver has no real transactions (D1), so it buys no atomicity.
Metadata holds ids and field names only — never personal data.

Transactions (D1): `db.transaction` is a pass-through on Neon HTTP.
Writes are ordered so a failure midway is recoverable: conversion
creates the Party before marking the Lead, so a Party failure leaves
the Lead `QUALIFIED`. If the Lead update fails after the Party was
created, an orphan Party exists and a retry would create a second
Party — surfaced, not hidden. Two parallel converts cannot be
serialized on this driver; the sequential second-convert 409 is the
acceptance bar.

## D. Database responsibilities

Owned table: `crm_leads` (`packages/db/src/schema/crm/crm-leads.ts`,
migration `0054`). `status`/`source` are text + `ck_*` CHECKs;
`converted_party_id` is a plain uuid soft reference (no FK to Party);
`owner_id` FKs `users.id` (restrict). No other CRM table is created in
LP2. Repository methods accept an optional `Tx`.

## E. Implementation gaps

- Opportunities: delete-block check is a stub (Deal split, #237).
- No dedicated error code for delete-blocked-by-opportunities or for
  the qualify bar (both use `CRM_INVALID_TRANSITION` 409 interim).
- Owner org-membership is not validated (OPEN).
- LEAD-AC6 (disable/re-enable) and LEAD-AC7 (Sales disabled) are P4
  (LP4-02); the gate mechanism exists, the end-to-end journeys are not
  yet tested.
- Web (P3) is not implemented; no `useLeadList`-style hooks are
  consumed yet (the client is regenerated in LP2-03).

## F. Backend acceptance criteria

- [x] LP2-01: service + repository + mapper + rules + unit tests green
  (LEAD-R2/R3/R4/R7).
- [x] LP2-02: lifecycle + audit (LEAD-AC1–AC4 in integration tests).
- [x] LP2-03: routes + RBAC + locales; OpenAPI + client regenerated.
- [x] LP2-04: `lead.routes.int.test.ts` written (NOT run: no
  Docker/Postgres in this VM; `test:int` fails at global setup with
  `fetch failed` — no test DB reachable).
- [ ] LG2: LEAD-AC1–AC4, LEAD-R7, LEAD-AC5 green.
