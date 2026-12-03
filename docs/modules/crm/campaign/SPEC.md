# CRM — Campaigns — Implementation Specification

| | |
|---|---|
| Version | 1.0 · 2026-12-01 |
| Status | **Proposed** — implementable spec (promoted from Planned v0.1) |
| Owner | Avuny-Bot-005 |
| Depends on | `core`, Party (shared contacts — via the Party service only), CRM v1 (`lead`, `opportunity`, `crm_activity`) — all **shipped** |
| Product module | `crm` — campaign is a sub-area of CRM, not a separate product module |
| Companion | [`IMPLEMENTATION-PLAN.md`](./IMPLEMENTATION-PLAN.md) · [`PROGRESS.md`](./PROGRESS.md) · [`TEST-PLAN.md`](./TEST-PLAN.md) |
| Issue | [#240](https://github.com/avuny/books/issues/240) — Campaigns (implementation tracker) |

> **v1 scope — attribution + reporting only, NO SENDING.**
>
> This spec authorises campaign records, static recipient lists, first-touch
> lead attribution, and reporting-only revenue. It authorises **no sending,
> no sequences, no delivery/open/click/bounce tracking** — v1 sends nothing.
> Sending is a phase-2 concern whose prerequisite is platform email
> infrastructure (see §12, row 4, and §6.5). Any agent that finds itself
> writing send code, a send endpoint, a tracking event, or a mail-provider
> integration on the basis of this file has misread it: stop and re-read
> this banner.
>
> This spec **promotes** the planned v0.1 file (2026-11-29). The planned
> file's sketches (§§5–8 there) are replaced below by normative sections.
> The planned acceptance criteria CAM-AC1–AC8 (v0.1 §11) described a
> sending implementation and do **not** carry over: v1 criteria are
> CAM-AC1–AC8 in §11 below, renumbered for this scope; the sending
> criteria are recorded as phase-2 criteria in §11.1 and are not testable
> in v1.

## 0. Reading order for agents

AGENTS.md, then this file sections 1 to 3, then the section for the current
phase, then §12 (implementation tasks / gates).

**Precedence.** (1) The nearest `AGENTS.md`; (2) the canonical CRM spec
`../crm/SPEC.md`; (3) `../README.md` (shared rules for the CRM split);
(4) this campaign spec. Where this file and the canonical CRM spec
disagree, the canonical CRM spec wins and this file MUST be corrected, not
followed.

**Shared rules are referenced, not duplicated.** Tenant isolation, money as
`bigint` minor units, the module gate, Party-service-only access, no
parallel customer master, no accounting or inventory effects, audit, and
the no-self-merge / branch rules are defined in `../README.md` and in the
canonical CRM spec (§§2, 4, 9). They are **not** restated here as normative
rules, so that no second, conflicting copy can drift. Campaign-specific
rules are numbered `CAM-R#` in §4.

**Notation.** MUST / SHOULD / MAY are normative. IDs: business rules
`CAM-R#` (§4), acceptance criteria `CAM-AC#` (§11), decisions `D-CRM-#`
(§14), phases `CAM-P#` (§12). There are no v1 `R#` rules for campaign
beyond CAM-R#; the canonical CRM rules R1–R15 apply through
`../README.md` §3.

## 1. Goals and non-goals

### 1.1 Purpose

Campaigns answer one question: **which campaigns bring in leads that
convert, and what revenue do they end up producing?** That is the named
use case (owner request, 2026-12-01). Nothing else depends on campaigns.

To answer it, v1 gives an organization a way to:

1. Define a campaign (a named, dated, channelled effort with a cost and a
   status).
2. Address a defined audience as a **static recipient list** over Leads and
   converted Parties — named people, recorded once, never re-resolved.
3. Attribute leads to the campaign that sourced them, **first-touch only**
   (CAM-R2): one `campaign_id`, set at lead creation, never overwritten.
4. Report, per campaign, how many leads it sourced, how many converted,
   how many opportunities were won, and what revenue those wins produced
   (reporting only, §10). No Sales document is ever created by a campaign
   action.

### 1.2 Non-goals (v1) — explicit

- **Sending, sequences, and bulk mail.** No send endpoint, no scheduled
  send, no automated sequence. A campaign in v1 cannot send anything to
  anyone. Sending needs platform email infrastructure, which is a phase-2
  prerequisite (§12, row 4), not a campaign decision.
- **Delivery / open / click / bounce / unsubscribe tracking.** There is no
  tracking event table and no tracking endpoint in v1. Consent, bounces
  and unsubscribes are handled by the platform email infrastructure when
  it exists (suppression list keyed by address, owned there, not in the
  campaign module). Campaign v1 records no consent state.
- **Support ticketing.** D-CRM-11b is still OPEN and planned only; ticketing
  is a separate future area and is **not** specified here at all (no schema
  sketch, no criteria, no decisions beyond D-CRM-11b itself).
- **Segments / segmentation engine.** No segment table, no audience rule,
  no re-resolution. D-CRM-9 is closed (2026-12-02, deferred to Party); campaign
  audiences are static lists only.
- **Lead scoring models, telephony integrations, and email-provider
  integrations.** Any provider choice is a future platform decision, not
  a campaign decision.
- **A customer portal, and any industry-specific CRM flavour.**
- **Quoting, sales orders, invoices, or any accounting posting; stock
  reservation, delivery, or warehouse behaviour.** Campaign-attributed
  revenue is reporting-only and MUST NOT become quotation functionality
  (D-CRM-10, OPEN).
- **Automatic lead matching, linking, or merging against existing Parties**
  (Party SPEC §2.2: no automatic matching). Campaign enrolment MUST NOT
  become a back door to automatic matching.
- Per-organization custom pipeline stages, multi-currency conversion / FX,
  automatic creation of a Sales quote or order on win, and team /
  round-robin assignment — the canonical spec's other v1 non-goals,
  unaffected by this file.

## 2. Domain model and boundaries

### 2.1 Entities

| Entity | Owns | Description |
|---|---|---|
| **Campaign** | Campaign | A named marketing effort: name, channel, dates, cost, status. The only campaign-owned aggregate. |
| **Campaign recipient** | Campaign | One addressee of one campaign: the Lead or converted Party addressed, recorded at enrolment time. A static snapshot, not a rule. |
| **Lead attribution** | Lead (reference only) | A Lead's `campaign_id`: the campaign that sourced it, first-touch. Stored on the Lead row, set at creation, immutable. Campaign owns no Lead field beyond this reference. |

No other campaign entity exists in v1. In particular there is no send,
no message, no tracking event, no segment, and no suppression record.

### 2.2 What campaign owns and must not touch

Campaign owns only its own campaign rows and recipient rows, plus the
`campaign_id` reference written onto a Lead at creation. It **must not**:

- **Query Party tables directly.** All Party reads go through the Party
  service (canonical CRM spec INV-CRM-2, referenced from `../README.md`).
  A recipient that is a Party is resolved through that service; the
  campaign stores the Party id as a plain `uuid` soft reference (no DB FK
  into Party tables).
- **Create a parallel customers table, or a parallel contacts table.**
  Party is the only customer identity (INV-CRM-3). A recipient list is a
  *reference* to Leads / Parties for one campaign, not a second contact
  master, and MUST NOT be synced into a standing contact collection.
- **Write to Sales, Inventory, Purchasing, or Accounting tables**, or call
  their private services/repositories (INV-CRM-4).
- **Send mail directly, or at all in v1.** There is no send path.
- **Post journals, move stock, create invoices, or change an
  organization's entitlement or module state.**
- **Own segments.** Audience building is a static list (CAM-R3). If
  segmentation is ever decided (D-CRM-9), a later spec revision owns that
  change; this spec MUST NOT assume CRM owns segments.

### 2.3 Relationships

- One Campaign → zero or more Recipients; one Recipient → exactly one
  addressee — a Lead **or** a converted Party, never both, never neither
  (by analogy with canonical CRM R11).
- One Lead → zero or one Campaign (`campaign_id`, nullable): the campaign
  that sourced it, first-touch (CAM-R2). A Lead created without a campaign
  stays unattributed (`campaign_id` NULL).
- One converted Party → zero or more Campaigns that listed it as a
  recipient. Recipient rows are never back-filled from attribution: a Lead
  attributed to a campaign is **not** automatically a recipient of it, and
  a recipient is **not** automatically attributed — the two are separate
  facts.
- An Opportunity's win / loss is a CRM state change only (canonical spec
  §9). Campaign influence on an Opportunity is reporting-only attribution
  through its Lead's `campaign_id`, never a trigger for a Sales document.

### 2.4 Invariants

- Every campaign row carries a non-null `organization_id`, and every query
  is scoped by it (cf. INV-CRM-5).
- Disabling the campaign area never deletes campaign data (cf. INV-CRM-7,
  CAM-R6).
- Campaigns work with Sales disabled (cf. INV-CRM-8); no campaign action
  requires Sales.
- Money, if a campaign carries a cost, is `bigint` minor units plus
  `currency_code`, with no FX conversion (cf. INV-CRM-6, CAM-R8). Cost is
  optional (nullable) — a campaign with unknown cost has `cost_minor`
  NULL.
- Attribution is first-touch and immutable (CAM-R2). No campaign action
  may rewrite a Lead's `campaign_id`.

## 3. Lifecycle and status model

### 3.1 Campaign status

| Status | Meaning | Entry |
|---|---|---|
| `DRAFT` | Being set up: name, channel, dates, cost, recipients may change. No reporting restriction. | Creation |
| `ACTIVE` | Running: the campaign window is open; recipients may still be added; leads may be attributed to it. | `activateCampaign` from `DRAFT` |
| `COMPLETED` | Ended: the window is closed; reporting only. No new recipients, no new attribution. | `completeCampaign` from `ACTIVE` |
| `CANCELLED` | Abandoned: reporting only. No new recipients, no new attribution. | `cancelCampaign` from `DRAFT` or `ACTIVE` |

Status changes only through the lifecycle methods in §6.3
(`activateCampaign`, `completeCampaign`, `cancelCampaign`). A generic
`PATCH` supplying a status field MUST be rejected with
`CRM_INVALID_TRANSITION` (409) (CAM-R5). There is no reopen: `COMPLETED`
and `CANCELLED` are terminal.

**Attribution and status.** A Lead may be attributed to a campaign only
while that campaign is `DRAFT` or `ACTIVE`. Attributing to a `COMPLETED`
or `CANCELLED` campaign is rejected (`CRM_CAMPAIGN_NOT_ATTRIBUTABLE`,
409). Attributing to a `DRAFT` campaign is allowed — the campaign is
being set up and leads are already arriving from it.

**Recipients and status.** Recipients may be added or removed while the
campaign is `DRAFT` or `ACTIVE` only. A `COMPLETED` or `CANCELLED`
campaign's recipient list is frozen (read-only).

### 3.2 Recipient lifecycle

A recipient row has no status of its own in v1: it exists (enrolled) or
it does not (removed). Removal is a hard delete of the recipient row
only — it deletes no Lead, no Party, and no campaign, and it is audited
(CAM-R9). There is no suppression state in v1 (no sending, §1.2).

## 4. Business rules

| ID | Rule |
|---|---|
| CAM-R1 | **Tenant isolation.** Every campaign read and write is scoped by `organization_id` from the authenticated session, never from a client-supplied tenant id alone. Cross-organization references are impossible by construction; other-org rows return 404 / empty. |
| CAM-R2 | **First-touch attribution, immutable.** A Lead's `campaign_id` is set only at lead creation (from the create request, when the caller supplies a campaign of the same organization in `DRAFT` or `ACTIVE` status). It is never overwritten by a later campaign, never changed by an update, and never cleared. A generic update supplying `campaign_id` is rejected (`CRM_INVALID_TRANSITION`, 409). A Lead created without a campaign stays unattributed (`campaign_id` NULL). |
| CAM-R3 | **Static recipient lists, no segments.** A recipient is added explicitly, one addressee at a time, and is a snapshot: exactly one of `lead_id` / `party_id`, both soft references (no DB FK into Party tables), belonging to the same organization as the campaign. The addressee MUST be a Lead or a **converted** Party (a Party with an active `CUSTOMER` role, resolved via the Party service). Later changes to the Lead / Party do not rewrite the recipient row. There is no segment table, no audience rule, and no re-resolution. |
| CAM-R4 | **No sending in v1.** There is no send endpoint, no sequence, and no tracking event. Any request that would send, schedule a send, or record a delivery/open/click/bounce event has no endpoint to call. Sending is a phase-2 concern whose prerequisite is platform email infrastructure (§12, row 4). |
| CAM-R5 | **No silent status writes.** Campaign status changes only through the lifecycle methods in §6.3. A generic `PATCH` supplying a `status` field is rejected with `CRM_INVALID_TRANSITION` (409). |
| CAM-R6 | **Disable never deletes.** Disabling or suspending the `crm` module MUST NOT delete, archive-away, or purge any campaign row, recipient row, or audit record, and MUST NOT set `deleted_at` on any row. While disabled, writes MUST be rejected (`CRM_MODULE_DISABLED`, 403). Re-enabling MUST restore the exact prior state, including stored role permissions, without rewriting role assignments. |
| CAM-R7 | **No Sales / accounting / inventory effects.** A campaign action MUST NOT post journal entries, create invoices, credit notes, payments, or receivables, reserve or move stock, or create a Sales document of any kind. Campaign-attributed revenue is reporting-only (§10) and MUST NOT become quotation functionality (D-CRM-10). |
| CAM-R8 | **Money is `bigint` minor units + `currency_code`, no FX.** `cost_minor` is a `bigint` of minor currency units, `>= 0`, or NULL when the cost is unknown. No float / decimal money, no FX conversion. Reporting MUST group sums by currency, never sum across currencies. |
| CAM-R9 | **Every mutation is audited.** Every campaign create, update, status change, recipient add/remove, and delete writes an audit / activity-log entry with actor, organization, record id, previous value, new value and timestamp, in the same transaction as the state change where the driver allows it. Audit metadata MUST contain ids and field names only — no personal data (names, emails, phones) in log metadata. Audit entries are never deleted. |


## 5. Database design

**Tables created in v1:** `crm_campaigns`, `crm_campaign_recipients`, plus
one nullable column on the existing `crm_leads` table. No other table is
created. In particular there is no send table, no tracking-event table, no
segment table, and no suppression table in v1.

### 5.1 `crm_campaigns`

| Column | Type | Notes |
|---|---|---|
| `id` | `uuid` PK, default `gen_random_uuid()` | |
| `organization_id` | `uuid` NOT NULL | Tenant scope (CAM-R1); indexed, first in tenant indexes |
| `name` | `text` NOT NULL | Non-empty; max 200 chars (contract-level) |
| `channel` | `campaign_channel` enum NOT NULL | See §5.4 |
| `status` | `campaign_status` enum NOT NULL, default `'DRAFT'` | See §3.1 |
| `start_date` | `date` NULL | Campaign window start; NULL = no start bound |
| `end_date` | `date` NULL | Campaign window end; NULL = no end bound; CHECK `end_date IS NULL OR start_date IS NULL OR end_date >= start_date` |
| `cost_minor` | `bigint` NULL | Cost in minor units, `>= 0` when present (CAM-R8); NULL = unknown cost |
| `currency_code` | `varchar(3)` NULL | Required when `cost_minor` is present, MUST be NULL when `cost_minor` is NULL; CHECK enforces both directions |
| `owner_id` | `uuid` NOT NULL | Single owner in v1 (cf. canonical R5); a user of the organization |
| `created_at` / `updated_at` | `timestamptz` NOT NULL, default `now()` | |
| `deleted_at` | `timestamptz` NULL | Soft delete only |

Indexes: `(organization_id, status)`, `(organization_id, created_at DESC)`.
Unique: none beyond PK (campaign names are not unique).

### 5.2 `crm_campaign_recipients`

| Column | Type | Notes |
|---|---|---|
| `id` | `uuid` PK, default `gen_random_uuid()` | |
| `organization_id` | `uuid` NOT NULL | Tenant scope; indexed, first in tenant indexes |
| `campaign_id` | `uuid` NOT NULL, FK → `crm_campaigns.id` | Same-organization enforced by service (CAM-R3); DB CHECK cannot cross tables — the service rejects cross-org enrolment |
| `lead_id` | `uuid` NULL, soft reference | Exactly one of `lead_id` / `party_id` NOT NULL (DB CHECK); no DB FK into Party tables; no FK into `crm_leads` either (soft reference, consistent with the CRM pattern for Party ids) |
| `party_id` | `uuid` NULL, soft reference | See above; the Party MUST have an active `CUSTOMER` role at enrolment (resolved via the Party service, CAM-R3) |
| `created_at` | `timestamptz` NOT NULL, default `now()` | Enrolment snapshot time |

Indexes: `(organization_id, campaign_id)`, `(organization_id, lead_id)`,
`(organization_id, party_id)`. Unique: `(campaign_id, lead_id)` and
`(campaign_id, party_id)` where the respective column is NOT NULL — the
same addressee cannot be enrolled twice in one campaign.

### 5.3 Lead attribution column

`crm_leads` gains one nullable column, added by the campaign migration
(append-only, one logical change per migration):

| Column | Type | Notes |
|---|---|---|
| `campaign_id` | `uuid` NULL | Soft reference to `crm_campaigns.id` (no DB FK). Set only at lead creation (CAM-R2); the service rejects any later write. Index `(organization_id, campaign_id)` for reporting. |

No change to the fixed `LeadSource` enum. Attribution is a separate
reference, not a new source value.

### 5.4 Enums

- `campaign_channel`: `EMAIL` | `SOCIAL_MEDIA` | `EVENT` |
  `ADVERTISING` | `REFERRAL` | `OTHER`. The channel records where the
  campaign ran; it is descriptive only and implies no sending capability
  in v1 — an `EMAIL` channel campaign still sends nothing.
- `campaign_status`: `DRAFT` | `ACTIVE` | `COMPLETED` | `CANCELLED`
  (§3.1).

### 5.5 Constraints the implementation must enforce

- One addressee per enrolment (CAM-R3, §2.3); enforced by DB CHECK +
  service validation + the unique indexes in §5.2.
- Soft references to Party, never a DB foreign key into Party tables (cf.
  canonical spec §5.1).
- `organization_id` non-null on every row; soft delete via `deleted_at`
  on campaigns (recipient rows are hard-deleted on removal, §3.2).
- Money (cost) as `bigint` minor units; one logical change per migration;
  never hand-edit generated SQL — per `../README.md` and canonical spec
  §5.6.

## 6. Contracts and API

Route prefix follows the canonical convention
(`/organizations/{orgId}/crm/…`, canonical spec §6.1, ⚠ verify at
CAM-P0). All endpoints are permission-checked and module-gated
(`requireModule('crm')`, once registered); the module gate runs before
the permission check.

### 6.1 Endpoints

| Endpoint | Purpose | Permission |
|---|---|---|
| `GET /organizations/{orgId}/crm/campaigns` | List campaigns (filter by `status`, `channel`; paginated) | `list:campaign` |
| `POST /organizations/{orgId}/crm/campaigns` | Create a campaign in `DRAFT` | `create:campaign` |
| `GET /organizations/{orgId}/crm/campaigns/{id}` | Get one campaign (with recipient count) | `read:campaign` |
| `PATCH /organizations/{orgId}/crm/campaigns/{id}` | Update name / channel / dates / cost / owner. A `status` field in the body is rejected (`CRM_INVALID_TRANSITION`, 409, CAM-R5) | `update:campaign` |
| `DELETE /organizations/{orgId}/crm/campaigns/{id}` | Soft-delete a campaign (sets `deleted_at`); recipients and attribution history are retained | `delete:campaign` |
| `POST /organizations/{orgId}/crm/campaigns/{id}/activate` | `DRAFT` → `ACTIVE` | `update:campaign` |
| `POST /organizations/{orgId}/crm/campaigns/{id}/complete` | `ACTIVE` → `COMPLETED` | `update:campaign` |
| `POST /organizations/{orgId}/crm/campaigns/{id}/cancel` | `DRAFT` / `ACTIVE` → `CANCELLED` | `update:campaign` |
| `GET /organizations/{orgId}/crm/campaigns/{id}/recipients` | List recipients (paginated, with addressee summary) | `list:campaign` |
| `POST /organizations/{orgId}/crm/campaigns/{id}/recipients` | Enrol one addressee (`lead_id` XOR `party_id`) | `update:campaign` |
| `DELETE /organizations/{orgId}/crm/campaigns/{id}/recipients/{recipientId}` | Remove one recipient (hard delete of the recipient row only) | `update:campaign` |
| `GET /organizations/{orgId}/crm/campaigns/{id}/report` | Per-campaign report (§10): leads sourced, converted leads, won opportunities, revenue by currency | `read:campaign` |

There is **no** send endpoint, no schedule endpoint, and no tracking
endpoint in v1 (CAM-R4). A `POST …/send` MUST NOT be added by citing
this spec.

### 6.2 Service methods

Six mandatory `Result`-returning methods (canonical pattern) plus the
lifecycle and recipient methods:

- `listCampaigns`, `getCampaign`, `createCampaign`, `updateCampaign`,
  `deleteCampaign` (soft delete), `restoreCampaign` (clear `deleted_at`;
  restores the exact prior state).
- Lifecycle: `activateCampaign`, `completeCampaign`, `cancelCampaign`
  (§6.3).
- Recipients: `listRecipients`, `addRecipient`, `removeRecipient`.
- Reporting: `getCampaignReport` (§10).

### 6.3 Lifecycle rules

- `activateCampaign`: `DRAFT` → `ACTIVE` only; any other source state is
  rejected with `CRM_INVALID_TRANSITION` (409).
- `completeCampaign`: `ACTIVE` → `COMPLETED` only; otherwise 409.
- `cancelCampaign`: `DRAFT` / `ACTIVE` → `CANCELLED` only; otherwise 409.
- `COMPLETED` and `CANCELLED` are terminal: no lifecycle method, no
  recipient add/remove, and no new attribution may touch them (CAM-R2,
  §3.1).
- Every lifecycle transition writes an audit entry (CAM-R9).

### 6.4 Attribution hook on lead creation

Lead creation accepts an optional `campaign_id` in the create request.
The lead service (not the campaign service) validates it: the campaign
MUST exist, belong to the same organization, and be in `DRAFT` or
`ACTIVE` status; otherwise creation is rejected
(`CRM_CAMPAIGN_NOT_ATTRIBUTABLE`, 409). On success the Lead row stores
`campaign_id` and it is returned in the Lead DTO. No other write path
sets `campaign_id`: lead update rejects a `campaign_id` field
(`CRM_INVALID_TRANSITION`, 409, CAM-R2), and conversion does not touch
it — the converted Party carries no campaign reference; attribution lives
on the Lead and is reported through it.

### 6.5 Error codes (UPPER_SNAKE)

| Code | Meaning |
|---|---|
| `CRM_CAMPAIGN_NOT_FOUND` | Campaign id does not exist (or is soft-deleted / other-org → 404) |
| `CRM_CAMPAIGN_NOT_ATTRIBUTABLE` | Lead attribution to a campaign that does not exist, is other-org, or is `COMPLETED` / `CANCELLED` |
| `CRM_CAMPAIGN_RECIPIENT_REQUIRED` | Enrolment supplies neither `lead_id` nor `party_id`, or both |
| `CRM_CAMPAIGN_RECIPIENT_INVALID` | Addressee does not exist, is other-org, or (for a Party) has no active `CUSTOMER` role |
| `CRM_CAMPAIGN_RECIPIENT_DUPLICATE` | Addressee already enrolled in this campaign (409) |
| `CRM_CAMPAIGN_FROZEN` | Recipient add/remove on a `COMPLETED` / `CANCELLED` campaign (409) |
| `CRM_INVALID_TRANSITION` | Illegal lifecycle move, or a `status` / `campaign_id` field in a generic update (409) |
| `CRM_MODULE_DISABLED` | Write while the `crm` module is disabled (403) |
| `CRM_CAMPAIGN_COST_INVALID` | `cost_minor` negative, or `cost_minor` / `currency_code` supplied without the other (422) |
| `CRM_CAMPAIGN_LIMIT_REACHED` | Monthly campaign quota used up on first save (403) |

### 6.6 Phase-2 prerequisite (not v1)

Sending, sequences and tracking require platform email infrastructure:
a send API, delivery and bounce webhooks, and a suppression list keyed by
address, owned by the platform — with consent, bounces and unsubscribes
handled there, not in the campaign module. Provider and sending domain
are the owner's decision when that platform piece is scheduled. The
owner's recorded guidance: marketing mail MUST be sent from a **separate
subdomain**, so spam complaints cannot hurt password-reset and invoice
emails. No phase-2 work starts until that infrastructure exists and this
spec is revised to reference it.

## 7. UI

Screens live under the canonical feature-folder convention
(`features/crm-module`, canonical spec §7), in the CRM sidebar group
alongside Lead / Deal / Activity:

- **Campaign list** (`/crm/campaigns`): name, channel, status, dates,
  cost (with currency), recipient count, attributed-lead count; filters
  by status and channel; empty state "No campaigns yet".
- **Campaign detail** (`/crm/campaigns/$campaignId`): fields, status
  with lifecycle buttons (Activate / Complete / Cancel, only the legal
  moves shown), recipient list with add/remove, attribution summary, and
  the §10 report (leads sourced, converted, won, revenue by currency).
- **Campaign form** (create / edit): name, channel, dates, cost +
  currency, owner. Status is never an editable form field.
- **Lead detail attribution display**: a Lead attributed to a campaign
  shows the campaign name (linking to the campaign detail); an
  unattributed Lead shows nothing. Lead create/edit forms accept an
  optional campaign picker (only `DRAFT` / `ACTIVE` campaigns of the
  organization); the picker is hidden once the Lead has a `campaign_id`.
- Copy keys in the `campaign` locale namespace (or the `crm` namespace if
  that is the established pattern at implementation time), English and
  Arabic parity, RTL behaviour — per `../README.md`; no keys are defined
  here. Every server operation remains protected by the module gate and
  permissions (§8); the UI is a usability layer only.

## 8. Permissions

| Resource | Actions | Meaning |
|---|---|---|
| `campaign` | `list:campaign`, `create:campaign`, `read:campaign`, `update:campaign`, `delete:campaign` | `delete:campaign` is soft-delete only; deleting a campaign MUST NOT delete its recipient rows, its attributed Leads, or its audit history. Recipient add/remove is `update:campaign`. |

Registry entry: resource `campaign` with `productModule: 'crm'`
(D-CRM-8 interim: one resource per CRM area). Default grants for
built-in roles follow the closest business resource (`opportunity`) at
implementation time and MUST be proposed in CAM-P1 and confirmed at
CAM-G1. The module gate runs before any permission check. Portal users
are out of scope.

## 9. Accounting and inventory effects

**None — now or in v1.**

- A campaign MUST NOT post journal entries, create invoices, credit
  notes, payments, or receivables.
- A campaign MUST NOT reserve, issue, receive, or move stock.
- A campaign create, status change, recipient add/remove, or report read
  MUST NOT create a Sales document of any kind.
- Campaign-attributed revenue (§10) is computed from Opportunities that
  were won through the normal Deal flow; the report reads Deal state, it
  never writes it and never triggers a commercial document.
- If a future integration is ever approved (e.g. campaign-attributed
  revenue posting), it MUST be specified as a new, explicit integration
  section in a revised spec — event or service call, idempotency key, and
  the exact effect — and MUST NOT be added silently inside a report or
  lifecycle method (cf. canonical spec §9).

## 10. Reporting and reconciliation

`GET /organizations/{orgId}/crm/campaigns/{id}/report` returns live
aggregates for one campaign (no reporting table or snapshot in v1):

- **Leads sourced:** count of Leads with `campaign_id` = this campaign
  (first-touch, CAM-R2).
- **Converted leads:** count of those Leads with status `CONVERTED`.
- **Opportunities won:** count of Opportunities whose Lead is attributed
  to this campaign and whose stage is `WON`.
- **Revenue:** sum of `amount_minor` of those won Opportunities, grouped
  by `currency_code`, never summed across currencies (CAM-R8).
- **Cost:** the campaign's `cost_minor` + `currency_code` as stored
  (NULL when unknown). No ROI is computed in v1 — cost and revenue are
  reported side by side, in their own currencies, and any ROI is a
  human judgement, not a stored number.

Reconciliation: attributed Leads are the record — the report counts the
Lead rows, it does not re-resolve recipients. Recipient rows and
attribution are separate facts (§2.3); the report MUST NOT count
recipients as sourced leads. Reports MUST respect module access and
organization scoping, and MUST NOT include personal data beyond what the
viewer is permitted to read on the underlying records (cf. canonical
spec §10).

## 11. Acceptance criteria

Numbered `CAM-AC#`. Each maps to a test in TEST-PLAN.md.

| ID | Criterion | Maps to |
|---|---|---|
| CAM-AC1 | A user with `create:campaign` can create a campaign in `DRAFT`; no send, no enrolment, and no Party write occurs on creation. | §2, §6, CAM-R4 |
| CAM-AC2 | First-touch attribution: a Lead created with a `campaign_id` keeps it; a later campaign cannot overwrite it; a generic update supplying `campaign_id` is rejected (409); a Lead created without a campaign stays unattributed (`campaign_id` NULL); attribution to a `COMPLETED` / `CANCELLED` campaign is rejected (409). | CAM-R2, §6.4 |
| CAM-AC3 | Static recipient list: a campaign can enrol a Lead or a converted Party, exactly one addressee per enrolment; enrolling the same addressee twice is rejected (409); enrolment records the snapshot at enrolment time and is not re-resolved. | CAM-R3 |
| CAM-AC4 | Reporting-only revenue: the per-campaign report shows leads sourced, converted leads, won opportunities, and revenue grouped by currency; no campaign action creates a Sales document, invoice, or journal. | §10, CAM-R7 |
| CAM-AC5 | A user from organization A cannot read, list, update or delete organization B's campaigns (404 / empty). | CAM-R1 |
| CAM-AC6 | With the campaign area disabled, writes are rejected (`CRM_MODULE_DISABLED`, 403), data is retained, and re-enabling restores the exact prior state. | CAM-R6 |
| CAM-AC7 | With Sales disabled, the full campaign flow (create → activate → enrol → attribute → complete → report) works end to end; no Sales document is created. | §9, CAM-R7 |
| CAM-AC8 | Every campaign status change, recipient add/remove, and mutation writes an audit entry with actor, organization, previous and new values; audit metadata contains ids and field names only. | CAM-R9 |

### 11.1 Phase-2 criteria (NOT testable in v1)

The planned v0.1 criteria that described sending are deferred, not
deleted. They become criteria only when the phase-2 prerequisite (§6.6)
exists and this spec is revised:

- **P2-AC1 (planned):** A campaign cannot be sent to an unsubscribed or
  hard-bounced addressee; the send is refused / suppressed for that
  addressee and the suppression is recorded (platform suppression list).
- **P2-AC2 (planned):** Sending a campaign records exactly the addressees
  resolved at send time; later list changes do not rewrite send history.
- **P2-AC3 (planned):** Delivery, open, click, bounce and unsubscribe
  events are tracked per send and reported per campaign.

No test for P2-AC1–P2-AC3 may be written in v1.

## 12. Implementation tasks

Phases with task ids, "done when", and gates. Tracker: PROGRESS.md.
Implementation follows the per-module plan in
[`IMPLEMENTATION-PLAN.md`](./IMPLEMENTATION-PLAN.md).

| Phase | Title | Tasks | Gate |
|---|---|---|---|
| CAM-P0 | Decisions and verification | CAM-P0-01..03 | CAM-G0 |
| CAM-P1 | Contracts, database, registry | CAM-P1-01..03 | CAM-G1 |
| CAM-P2 | Server: campaigns, recipients, attribution | CAM-P2-01..03 | CAM-G2 |
| CAM-P3 | Web: campaign list, detail, recipients | CAM-P3-01..02 | CAM-G3 |
| CAM-P4 | Reporting, disable, Sales-disabled hardening | CAM-P4-01..02 | CAM-G4 |
| CAM-P5 | Hardening and acceptance | CAM-P5-01..02 | CAM-G5 |

**Gate CAM-G5:** CAM-AC1–AC8 green; lint, typecheck, unit, integration
and e2e tests pass. The module is ready for review — **not** for
self-merge.

### 12.1 Promotion checklist (from planned v0.1 §12) — satisfied

| # | Precondition | Status / evidence |
|---|---|---|
| 1 | **Owner demand.** A product owner asks for campaigns explicitly, with a named use case. | ✅ 2026-12-01 — owner request: "which campaigns bring in leads that convert, and what revenue they end up producing (reporting only)". Nothing else depends on it. |
| 2 | **D-CRM-11 decided.** Resolved in scope, with a scope statement — not left OPEN while work starts. | ✅ D-CRM-11 split 2026-12-01: **D-CRM-11a campaigns APPROVED** (in scope, narrowly as §1); **D-CRM-11b support ticketing OPEN**, planned only. See §14. |
| 3 | **Party tags / segmentation decided (D-CRM-9).** Audience building depends on it. | ✅ Interim confirmed 2026-12-01: static recipient lists, no segment engine; segments deferred to Party. D-CRM-9 stays OPEN; campaign does not own segments. |
| 4 | **Email / notification infrastructure decided.** | ✅ Deferred as a **phase-2 prerequisite**, recorded in §6.6: v1 sends nothing, so no provider decision is needed for v1. Provider and sending domain are the owner's decision when the platform piece is scheduled; marketing mail from a separate subdomain (owner guidance, 2026-12-01). |
| 5 | **Separate spec approval.** A new, implementable campaign spec written from `docs/templates/MODULE-SPEC.md`, reviewed and approved. | ⏳ This file (v1.0, 2026-12-01) + IMPLEMENTATION-PLAN.md, PROGRESS.md, TEST-PLAN.md — PR to `dev`, awaiting review. |
| 6 | **CRM v1 shipped and stable.** | ✅ Lead #236, Deal #237, Activity #238, Pipeline #239 all merged to `dev`; issues #236/#237/#238/#239 and umbrella #235 closed. |
| 7 | **Quotations boundary confirmed (D-CRM-10 context).** | ✅ Campaign-attributed revenue is reporting-only and MUST NOT become quotation functionality (§9, §10, CAM-R7). D-CRM-10 stays OPEN; no quotation fields in CRM. |

## 13. Repository checks before implementation

CAM-P0 MUST confirm each of these against the repository as it is on
`dev` — this spec does not assert them, it lists them as checks:

1. The `crm` product module registration and the permission-registry
   mechanism (how a new `campaign` resource is added — enum vs text,
   migration vs seed).
2. The route prefix and organization-segment convention (§6.1, ⚠ verify).
3. The module-gate mechanism and how a not-yet-registered sub-area is
   handled.
4. The Party service surface available for recipient validation: how a
   converted Party (active `CUSTOMER` role) is resolved, and what
   `assertActiveRole` covers.
5. The Lead service surface for the attribution hook (§6.4): where
   `campaign_id` is accepted at creation and rejected on update.
6. The audit / activity-log mechanism: how entries are written and what
   metadata is allowed.
7. The `Result` / `fail` / `handleResult` pattern, closure-based module
   factories, and the no-`any` rule in the server package (as at
   implementation time).
8. The web conventions for a new feature area, and the i18next locale
   setup for a new namespace.
9. Whether a `validate:modules` task and import-boundary lint exist in CI
   at that time, and what they check.
10. The status of the Modular Multi-Industry Platform spec (PR #226,
    merged 2026-11-29) and of PLATFORM-ADMIN-SPEC §1.2 — re-check both
    and record any conflict with this spec.

## 14. Decisions to preserve

### 14.1 Campaign decisions

| ID | Decision | Status | Outcome / interim |
|---|---|---|---|
| D-CRM-11a | Campaigns / marketing automation: in CRM scope, narrowly (attribution + reporting only, no sending)? | **APPROVED 2026-12-01** | In scope, narrowly as §1: campaign records, static recipient lists, first-touch attribution, reporting-only revenue. Sending, sequences and tracking are cut from v1; platform email infrastructure is a phase-2 prerequisite (§6.6). |
| D-CRM-11b | Support ticketing: in CRM scope, or planned only? | **OPEN** | Planned only. No spec, no build. Split from D-CRM-11 on 2026-12-01 so closing the campaign half does not drag in a ticketing build. |
| D-CRM-9 | Contact persons, tags, and segmentation: in CRM, or deferred to Party? | **APPROVED 2026-12-02** (Khaled 00:31: contact-person management deferred to Party, no CRM contact directory; tags and segments were covered earlier by the 2026-12-01 19:51 summary) | Deferred to Party. Campaign audiences are static recipient lists only (CAM-R3); no segment table, no audience rule, no re-resolution in v1. |
| D-CRM-10 | Quotations: estimate-only fields in CRM, or a separate sales-quotation module? | **OPEN** | No quotation fields in CRM. Campaign-attributed revenue is reporting-only and MUST NOT become quotation functionality (§9, CAM-R7). |

### 14.2 Decisions already made (preserve them)

- Campaigns are **in scope narrowly** (D-CRM-11a, approved 2026-12-01);
  support ticketing is planned only (D-CRM-11b, OPEN).
- Attribution is **first-touch and immutable** (CAM-R2): one `campaign_id`,
  set at lead creation, never overwritten.
- v1 sends nothing; sending needs platform email infrastructure
  (phase-2 prerequisite, §6.6). Marketing mail, when it exists, goes from
  a separate subdomain.
- CRM v1 is Leads, Opportunities, and Activities only; a won opportunity
  is a CRM state change only and creates no Sales document (canonical
  spec §9, INV-CRM-8).
- Party is the only customer identity; CRM never queries Party tables
  directly (INV-CRM-2, INV-CRM-3) — referenced from `../README.md`, not
  restated as a campaign rule.
- Money is `bigint` minor units + `currency_code`; no float money, no FX
  in v1 (INV-CRM-6, CAM-R8).
- Campaign status changes only through lifecycle methods, never by
  generic `PATCH` (CAM-R5).
- `crm` is a product module registered in the on-dev catalog; campaign is
  a `campaign` resource with `productModule: 'crm'` (D-CRM-8 interim).
- The Modular Multi-Industry Platform spec v0.2 (PR #226) is merged
  (2026-11-29); this spec does not depend on its merge.

---

*End of CRM Campaign specification — v1.0 (Proposed), Avuny-Bot-005, 2026-12-01.
Promoted from Planned v0.1 (2026-11-29) by owner decisions recorded
2026-12-01 (issue #240). No code is authorised by this file beyond the
implementation plan in IMPLEMENTATION-PLAN.md.*
