# Lead — Contracts Specification (CRM)

| | |
|---|---|
| Version | 0.1 · 2026-11-29 |
| Status | Proposed — contracts + registry + DB only (LP1, issue #236, gate LG1). Server (P2) and web (P3) are **planned, not implemented**. |
| Owner | Avuny-Bot-005 |
| Source spec | `~/workspace/books-bot-005/crm-split/lead/SPEC.md` v0.1 (Lead slice of the canonical CRM SPEC v0.1) |
| Contracts module | `packages/contracts/src/lead/` — `constants.ts`, `errors.ts`, `schemas.ts`, `locales/{en,ar}.json` (namespace **`crm`**) |
| Registry | `packages/contracts/src/modules/` — product module `crm`, resource `lead` |
| Database | `packages/db/src/schema/crm/` — table `crm_leads` |

This is the canonical specification for the Lead resource's business
behaviour, frontend requirements, and public API contract. The server
specification (`apps/server/src/api/modules/crm/SPEC.md`, planned in P2)
documents the backend implementation and must not redefine anything here.
Where this file and the Lead split SPEC disagree, the split SPEC wins;
record the deviation in `lead.todo.md`.

## A. Module overview

A **Lead** is a prospect that is not yet a customer: a CRM-owned contact
snapshot (contact name, company, email, phone) plus source, single owner,
and status. A Lead is **not** a Party — creating one creates no Party, no
role, and touches no Party table (LEAD-R2). Conversion is the one-way,
exactly-once step that creates a Party with an active `CUSTOMER` role via
the Party service (LEAD-R5, D-CRM-2 interim: always create a new Party, no
automatic matching, no linking UI).

Supported operations: create, read, offset-paginated list, cursor-paginated
options (`{ id, name }`), update (no status field), soft-delete, and the
lifecycle methods qualify, disqualify (reason required), convert, reopen.

Lifecycle (SPEC §3.1):

```text
NEW -> CONTACTED -> QUALIFIED -> CONVERTED
NEW / CONTACTED / QUALIFIED -> DISQUALIFIED
DISQUALIFIED -> NEW            (reopen, clears the reason)
```

`CONVERTED` is terminal. Any other transition is `CRM_INVALID_TRANSITION`
(409). `CONTACTED` is reached by an outreach Activity (owned by the
activity split) or by a manual mark; there is no separate lifecycle method
for it in v1.

Module boundaries: Lead code owns `crm_leads` only. It never queries Party
tables directly, never creates a parallel customers table, never writes to
Sales, Inventory, Purchasing or Accounting tables, and has no accounting or
inventory effects. Sales is optional — the whole Lead flow works with Sales
disabled (LEAD-AC7). Disabling `crm` never deletes Lead data (LEAD-R9).

Dependencies: Party (conversion target, via its service only), Organization
(tenant scoping), Role/RBAC (permissions), Activity log (audit).

## B. Frontend requirements (planned, P3)

Pages: `/crm/leads` (list) and `/crm/leads/{id}` (detail). Feature folder:
`features/lead-module` (flat convention `features/<resource>-module`).

- **List:** search (name/company/email/phone), status filter, owner filter,
  source filter; columns name, company, source, status, owner, created;
  offset pagination. Empty state (locale `empty.title`): "No leads yet —
  add your first lead."
- **Detail:** contact snapshot, status timeline (audit), linked
  opportunities summary (owned by the deal split), activity feed (owned by
  the activity split). Actions Qualify / Disqualify (reason dialog) /
  Convert / Reopen — shown only when the transition is allowed for the
  current status.
- **Create/edit form:** fields owner (required), contact name (required),
  company, email, phone, source. No status field on any form.
- **Convert dialog:** confirmation showing the Party that will be created
  (name, email, phone from the Lead snapshot) and that conversion cannot be
  undone; reuses the Party picker/display component for the preview only —
  it MUST NOT offer selecting an existing Party (D-CRM-2). With Sales
  disabled, invoicing copy is hidden and a degraded notice is shown.
- **Disqualify dialog:** reason field, required.
- Copy keys live in the `crm` namespace (`packages/contracts/src/lead/
  locales/{en,ar}.json`), English and Arabic parity, correct RTL behaviour.
  Emails, phones and URLs render `dir="ltr"` / `<bdi>` with `text-start`.
  Sidebar entries and routes derive from the filtered catalog (active
  modules only); Lead entries MUST NOT render when the module is disabled.
- The UI is a usability layer only. Every server operation remains
  protected (§D, §F).

## C. Business rules and domain behaviour

| ID | Rule |
|---|---|
| LEAD-R1 | Every Lead read/write is scoped by `organization_id`, taken from the authenticated session, never from a client-supplied tenant id alone. Other-org access returns 404 / empty. |
| LEAD-R2 | Creating a Lead creates no Party and touches no Party table. |
| LEAD-R3 | Every Lead has exactly one `owner_id` (a user of the organization) at creation; it MAY be changed by an authorized user. Team assignment is out of v1 (D-CRM-6). |
| LEAD-R4 | A Lead MAY move to `QUALIFIED` only when it has a contact name and at least one contact channel (email or phone). Enforced by the service, never only by the UI. |
| LEAD-R5 | Only a `QUALIFIED` Lead MAY be converted. Conversion creates exactly one Party with an active `CUSTOMER` role via the Party service, sets `converted_party_id`, and moves the Lead to `CONVERTED`. A second convert fails with `CRM_LEAD_ALREADY_CONVERTED` (409) and creates no second Party. |
| LEAD-R6 | Disqualifying REQUIRES a non-empty `disqualified_reason`, stored and shown on the Lead detail. |
| LEAD-R7 | Status changes only through the lifecycle methods. A generic update MUST NOT accept a status field; if one is supplied it MUST be rejected with `CRM_INVALID_TRANSITION` (409). Enforcement lives in the service (P2): `UpdateLeadSchema` carries no status field and Zod strips unknown keys, so the service must inspect the raw body. |
| LEAD-R8 | No duplicate customer identity: no customer table, no sync back from the Lead snapshot to the Party after conversion. |
| LEAD-R9 | Disabling/suspending `crm` MUST NOT delete, archive-away, or purge any Lead row, setting, or audit record. While disabled, Lead writes are rejected (`CRM_MODULE_DISABLED`, 403). |
| LEAD-R10 | Every Lead status change, conversion, and reopen writes an audit entry (activity-log actions `lead.created` / `lead.updated` / `lead.qualified` / `lead.disqualified` / `lead.converted` / `lead.reopened` / `lead.deleted`) with actor, organization, record id, previous and new values, in the same transaction as the state change. Audit metadata contains ids and field names only — no personal data. |

Edge cases: `get` on a soft-deleted row returns `CRM_LEAD_NOT_FOUND`
(404). `delete:lead` is soft-delete only and MUST be rejected when the Lead
has Opportunities (owned by the deal split). `converted_party_id` is a soft
reference (plain uuid, NO foreign key into Party tables); a missing Party
is `CRM_PARTY_NOT_FOUND` / `CRM_PARTY_ROLE_NOT_ACTIVE` at the service layer,
never a DB constraint failure. Leads carry no money fields.

## D. API contract and endpoint documentation

Base: `/organizations/{orgId}/crm/leads…`. All endpoints are
permission-checked and module-gated; the module gate runs before the
permission check (service-level entitlement check — there is no
`requireModule` middleware in this codebase). Validation failures are 422
with the repository's error shape. **None of these endpoints is implemented
yet (P2).** Operation IDs are stable and listed here so the web (P3) can be
built against them.

| Operation | Endpoint | Permission | Request | Response |
|---|---|---|---|---|
| LEAD-LIST | `GET /organizations/{orgId}/crm/leads` | `list:lead` | `LeadOffsetListQuerySchema` | `LeadOffsetListResponseSchema` |
| LEAD-OPTIONS | `GET /organizations/{orgId}/crm/leads/options` | `list:lead` | `LeadOptionsSchema` | `{ id, name }[]` cursor page |
| LEAD-CREATE | `POST /organizations/{orgId}/crm/leads` | `create:lead` | `CreateLeadSchema` | `LeadDtoSchema` |
| LEAD-GET | `GET /organizations/{orgId}/crm/leads/{id}` | `read:lead` | `LeadParamSchema` | `LeadDtoSchema` (+ opportunities summary, deal split) |
| LEAD-UPDATE | `PATCH /organizations/{orgId}/crm/leads/{id}` | `update:lead` | `UpdateLeadSchema` | `LeadDtoSchema` |
| LEAD-DELETE | `DELETE /organizations/{orgId}/crm/leads/{id}` | `delete:lead` | — | soft-delete; rejected when the Lead has Opportunities |
| LEAD-QUALIFY | `POST /organizations/{orgId}/crm/leads/{id}/qualify` | `qualify:lead` | — | `LeadDtoSchema` |
| LEAD-DISQUALIFY | `POST /organizations/{orgId}/crm/leads/{id}/disqualify` | `update:lead` | `DisqualifyLeadSchema` | `LeadDtoSchema` |
| LEAD-CONVERT | `POST /organizations/{orgId}/crm/leads/{id}/convert` | `convert:lead` | — | `LeadDtoSchema` |
| LEAD-REOPEN | `POST /organizations/{orgId}/crm/leads/{id}/reopen` | `update:lead` | — | `LeadDtoSchema` |
| LEAD-CONVERSION-RATE | `GET /organizations/{orgId}/crm/leads/reports/conversion-rate` | `list:lead` | `LeadConversionReportQuerySchema` | `LeadConversionReportSchema` |

Conversion rate (LP4-01, split SPEC §10): `CONVERTED / (CONVERTED +
DISQUALIFIED)` by source over an inclusive whole-day period on
`created_at`, derived live from `crm_leads` — no reporting table. The
rate is `null` when nothing reached a terminal outcome in the window;
leads with no source group under a `null` source row; soft-deleted and
other-org rows are excluded. A read, so it is not module-gated (LP2
decision); a user without `list:lead` must not see the values.

Schemas (reference, not duplicated here): `CreateLeadSchema`,
`UpdateLeadSchema` (no status field), `LeadDtoSchema`,
`LeadListItemDtoSchema`, `LeadOffsetListQuerySchema`,
`LeadOffsetListResponseSchema`, `LeadOptionsSchema`,
`LeadOptionDtoSchema`, `DisqualifyLeadSchema`, `LeadParamSchema`.

Error codes (`LeadErrorCode`, `packages/contracts/src/lead/errors.ts`):

| Code | When | HTTP |
|---|---|---|
| `CRM_LEAD_NOT_FOUND` | Lead missing, soft-deleted, or other-org | 404 |
| `CRM_INVALID_TRANSITION` | Status transition not allowed, or a status field supplied to a generic update (LEAD-R7) | 409 |
| `CRM_LEAD_ALREADY_CONVERTED` | `convertLead` on a `CONVERTED` lead | 409 |
| `CRM_CONVERSION_REQUIRES_QUALIFIED` | `convertLead` on a non-`QUALIFIED` lead | 409 |
| `CRM_PARTY_ROLE_NOT_ACTIVE` | Linked Party has no active `CUSTOMER` role (via Party service) | 422 |
| `CRM_PARTY_NOT_FOUND` | Linked Party cannot be resolved via the Party service | 404 |
| `CRM_DISQUALIFY_REASON_REQUIRED` | `disqualifyLead` without a reason | 422 |
| `CRM_MODULE_DISABLED` | Lead write while the module is disabled/suspended | 403 |
| `MODULE_NOT_ENABLED` | Platform module-gate rejection (shared platform code) | 403 |

There is no `CRM_LEAD_FORBIDDEN` code: the canonical SPEC §6.5 list is
exhaustive and permission failures use the platform's shared forbidden
handling.

## E. Frontend screen-to-API mapping (planned, P3)

| Frontend feature | Operation ID | API endpoint | Purpose |
|---|---|---|---|
| Leads listing | LEAD-LIST | `GET /organizations/{orgId}/crm/leads` | Offset-paginated leads with filters |
| Lead options (selectors) | LEAD-OPTIONS | `GET /organizations/{orgId}/crm/leads/options` | Cursor-paginated `{ id, name }` options |
| Create lead | LEAD-CREATE | `POST /organizations/{orgId}/crm/leads` | Create a lead (status `NEW`) |
| Lead detail | LEAD-GET | `GET /organizations/{orgId}/crm/leads/{id}` | One lead with opportunities summary |
| Edit lead | LEAD-UPDATE | `PATCH /organizations/{orgId}/crm/leads/{id}` | Update a lead (no status field) |
| Delete lead | LEAD-DELETE | `DELETE /organizations/{orgId}/crm/leads/{id}` | Soft-delete a lead |
| Qualify | LEAD-QUALIFY | `POST /organizations/{orgId}/crm/leads/{id}/qualify` | `CONTACTED` → `QUALIFIED` |
| Disqualify | LEAD-DISQUALIFY | `POST /organizations/{orgId}/crm/leads/{id}/disqualify` | → `DISQUALIFIED` with reason |
| Convert | LEAD-CONVERT | `POST /organizations/{orgId}/crm/leads/{id}/convert` | `QUALIFIED` → `CONVERTED`, creates the Party |
| Reopen | LEAD-REOPEN | `POST /organizations/{orgId}/crm/leads/{id}/reopen` | `DISQUALIFIED` → `NEW`, clears reason |

## F. Permissions and access control

Resource `lead`, product module `crm` (registry:
`packages/contracts/src/modules/registry.ts`).

| Action | Permission key | Meaning |
|---|---|---|
| `list` | `list:lead` | List + options endpoints |
| `create` | `create:lead` | Create a lead |
| `read` | `read:lead` | Get one lead |
| `update` | `update:lead` | Update, disqualify, reopen |
| `delete` | `delete:lead` | Soft-delete only |
| `qualify` | `qualify:lead` | Qualify (finer-grained than `update:lead`; confirmed at LP0 against the registry mechanism, sales_order confirm/close/cancel precedent) |
| `convert` | `convert:lead` | Convert (same confirmation) |
| `disqualify` (event only) | — (uses `update:lead`) | Logged as `lead.disqualified` |
| `reopen` (event only) | — (uses `update:lead`) | Logged as `lead.reopened` |

Proposed default grants (P2 confirms against how built-in roles hold the
closest business resource): Admin / Owner get all Lead actions; Sales /
Manager get all except `delete:lead`; Viewer / read-only roles get
`list:lead` and `read:lead` only. Administrator (`allow("*","*")`) and
Viewer (`allow("*","read")`) already cover `lead` with no role change.
Portal users are out of scope for CRM v1.

## G. Cross-module dependencies

- **Party** (`@avuny/contracts/party`): conversion target. Lead code uses
  the Party service only — never Party tables. `converted_party_id` is a
  soft reference.
- **Organization**: tenant scoping (`organization_id` non-null on every
  row; every query scoped by it).
- **Role / RBAC**: permission catalog is derived from the registry;
  `labels.resources.lead` and `labels.actions.qualify` / `convert` live in
  the role locales (en + ar).
- **Activity log**: events derived from the registry
  (`lead.created`, `lead.updated`, `lead.qualified`, `lead.disqualified`,
  `lead.converted`, `lead.reopened`, `lead.deleted`).
- **Sidebar**: `crm` group + `lead` option derived from the registry
  (`SIDEBAR_GROUPS`, `SIDEBAR_TREE`); the server-side permission map entry
  (`apps/server/src/api/modules/sidebar/sidebar.permission-map.ts`) is a P2
  task.
- **Entitlement**: product module `crm` (`dependsOn: ["core"]`,
  switchable, `defaultOn: false`, `showLocked: true`). `crm` is in no
  system plan's module list — which plan entitles CRM is a commercial
  decision for the owner.
- **Deal / Activity** (companion splits): Opportunities and Activities are
  NOT Lead concerns; conversion sets Opportunities' `party_id` through the
  Opportunity service, never by direct table writes.

## H. Acceptance criteria (LP1 scope)

- [ ] LP1-01: contracts build; locale parity script passes with `--errors`;
  `LeadStatus` / `LeadSource` constants, Zod schemas, DTOs, error codes,
  `crm` namespace en/ar complete.
- [ ] LP1-02: registry tests pass; `MODULE_CATALOG.crm` lists `lead`;
  `PERMISSION_CATALOG` contains `lead` with actions
  `list/create/read/update/delete/qualify/convert`; activity-log actions
  `lead.*` exist; sidebar shows the `crm` group with the Leads option.
- [ ] LP1-03: migration creates `crm_leads` (+ indexes + CHECKs) and nothing
  else; no `crm_opportunities`, `crm_activities`, or `crm_pipeline_stages`.
- [ ] LG1: contracts + migration + registry green; `validate:modules` does
  not exist in this repo, so LG1 cites contracts tests +
  `apps/server/src/api/modules/module-deps.test.ts` instead.

LEAD-AC1–LEAD-AC8 (split SPEC §11) are P2–P4 acceptance criteria and are
NOT green in LP1; they are tracked in the split `TEST-PLAN.md`.
