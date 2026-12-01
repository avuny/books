# CRM — Campaigns / Marketing Automation — Implementation Specification

| | |
|---|---|
| Version | 0.1 · 2026-11-29 |
| Status | **Planned** — not proposed for implementation, not approved |
| Owner | Avuny-Bot-005 |
| Depends on | `core`, Party (shared contacts — via the Party service only), CRM v1 (`lead`, `opportunity`, `crm_activity`) — all **future**, see §12 |
| Product module | `crm` — campaign is a **future sub-area of CRM**, not a separate product module |
| Companion | None. There is **no** `IMPLEMENTATION-PLAN.md`, `PROGRESS.md`, or `TEST-PLAN.md` for campaign, and none is to be created in v1. |

> **PLANNED ONLY — do not implement in v1. No tables, no routes, no permissions, no migrations.**
>
> This file records intent and open questions so a future owner does not have to
> re-derive them. It authorises **no** code, **no** migration, **no** contract,
> **no** registry entry, **no** route, and **no** UI. Any agent that finds itself
> writing campaign code, a campaign migration, or a campaign permission on the
> basis of this file has misread it: stop and re-read this banner.

## 0. Reading order for agents

This file (§§0–2, then §12 and §14) → the canonical CRM spec
`../crm/SPEC.md` (in the source workspace `~/workspace/books-bot-005/crm/SPEC.md`;
in the repo, `docs/modules/crm/SPEC.md`) → `../README.md`.

**Precedence.** (1) The canonical CRM spec; (2) `../README.md` (shared rules for
the CRM split); (3) this planned spec. Where this file and the canonical CRM spec
disagree, the canonical CRM spec wins and this file MUST be corrected, not followed.

**Shared rules are referenced, not duplicated.** Tenant isolation, money as
`bigint` minor units, the module gate, Party-service-only access, no parallel
customer master, no accounting or inventory effects, audit, and the
no-self-merge / branch rules are defined in `../README.md` and in the canonical
CRM spec (§§2, 4, 9). They are **not** restated here as normative rules, so that
no second, conflicting copy can drift. A future implementable campaign spec MUST
re-derive its rules from `../README.md` and the canonical CRM spec at that time,
not copy them from this file.

**Notation.** MUST / SHOULD / MAY in this file are normative **only for a future
implementation, if and when this spec is promoted** (see §12). In v1 they impose
nothing. IDs: decisions `D-CRM-#` (§14, all OPEN), future acceptance criteria
`CAM-AC#` (§11, all PLANNED). There are **no** v1 business rules (`R#`) and
**no** v1 acceptance criteria (`AC#`) for campaign.

**Explicit v1 statement.** No global AC/R applies to campaign implementation in
v1 — because there is no campaign implementation in v1. The canonical CRM
acceptance criteria AC1–AC14 (§11 of the canonical spec) cover Leads,
Opportunities, and Activities only; none of them covers, implies, or may be
extended to cover campaigns, segments, email automation, or tracking.

---

## 1. Goals and non-goals

### 1.1 Purpose (future only)

When — and only when — D-CRM-11 (§14) is decided in favour of building it,
campaigns would give an organization a way to:

1. Define a marketing campaign (a named, dated effort with a goal, e.g. a
   product launch, a re-engagement drive, or an event follow-up).
2. Address a defined audience, built from segments over Leads and converted
   Parties (see §1.2 and D-CRM-9 — segmentation itself is a separate open
   decision, deferred to Party).
3. Send, or schedule, email to that audience — one-off sends and simple
   automated sequences (e.g. welcome, follow-up after N days) — through the
   platform's notification / email infrastructure, not through a
   campaign-owned mail sender.
4. Track delivery, opens, clicks, bounces, and unsubscribes per recipient,
   and attribute later Lead / Opportunity outcomes to the campaign that
   sourced or influenced them (lead source attribution, §2.3).
5. Stop cleanly: unsubscribes and bounces MUST suppress future sends, and
   disabling the campaign area MUST NOT delete campaign, recipient, or
   tracking history (by analogy with INV-CRM-7; the future spec must confirm
   the exact rule in `../README.md`).

### 1.2 Non-goals (v1) — explicit

The following are **explicitly NOT in v1**. Listing them here does not make
them planned work; it records the boundary so v1 work is not pulled into them.

- Marketing automation, email campaigns, sequences, or bulk mail — canonical
  CRM spec §1.2, third bullet. This is the whole subject of this file.
- Support ticketing. D-CRM-11 covers campaigns **and** support ticketing
  together as "planned only"; ticketing is a separate future area and is
  **not** specified here at all (no schema sketch, no criteria, no decisions
  beyond D-CRM-11 itself).
- Lead scoring models, telephony integrations, and email-provider
  integrations (canonical CRM `IMPLEMENTATION-PLAN.md` §1, §11 — out of scope
  for the CRM plan; any provider choice is a future decision, not a v1 task).
- A customer portal, and any industry-specific CRM flavour.
- Quoting, sales orders, invoices, or any accounting posting; stock
  reservation, delivery, or warehouse behaviour. Campaigns MUST NOT acquire
  accounting or inventory effects when they are eventually built (§9).
- Automatic lead matching, linking, or merging against existing Parties
  (Party SPEC §2.2: no automatic matching). Campaign enrolment MUST NOT
  become a back door to automatic matching.
- Per-organization custom pipeline stages, multi-currency conversion / FX,
  automatic creation of a Sales quote or order on win, and team / round-robin
  assignment — these are the canonical spec's other v1 non-goals and are
  unaffected by this file.

Campaigns / marketing automation are also recorded as an explicit v1 non-goal
in PLATFORM-ADMIN-SPEC §1.2 (per the split brief; that spec is the global
mapping source for this statement). The canonical CRM spec §1.2 and D-CRM-11
(§14) are the CRM-side source of truth for the same boundary.

---

## 2. Domain model and boundaries

### 2.1 Future entities (sketch only — no tables exist)

| Entity | Would own (future) | Description |
|---|---|---|
| **Campaign** | Campaign (future) | A named marketing effort: goal, audience definition, content template reference, schedule, status. |
| **Segment** | Campaign / Party (future, undecided — see D-CRM-9) | A named, reusable audience definition over Leads and Parties. Ownership is **undecided**: D-CRM-9 defers tags / segmentation to Party, so a future campaign spec MUST NOT assume CRM owns segments. |
| **Campaign enrolment / recipient** | Campaign (future) | One addressee of one campaign: the Lead or Party addressed, send state, suppression state. |
| **Campaign send / message** | Campaign (future) | One send (one-off or one step of a sequence) to one recipient, with its delivery outcome. |
| **Campaign event** | Campaign (future) | A tracking event: delivered, opened, clicked, bounced, unsubscribed, complained. |

None of the above exists in v1. No row, table, contract, or DTO for any of
them may be created until §12 is satisfied.

### 2.2 What campaign would own and must not touch (future)

A future campaign implementation would own only its own campaign, enrolment,
send, and tracking records. It **must not**:

- **Query Party tables directly.** All Party reads go through the Party
  service (canonical CRM spec INV-CRM-2, referenced from `../README.md`).
  Audience building MUST resolve Parties through that service.
- **Create a parallel customers table, or a parallel contacts table.**
  Party is the only customer identity (INV-CRM-3). A campaign recipient list
  is a *reference* to Leads / Parties for one campaign, not a second contact
  master, and MUST NOT be synced into a standing contact collection.
- **Write to Sales, Inventory, Purchasing, or Accounting tables**, or call
  their private services/repositories (INV-CRM-4).
- **Send mail directly.** Sending, deliverability, bounce handling, and
  unsubscribe enforcement belong to the platform's notification / email
  infrastructure; campaign would request sends through it and record the
  outcomes. The provider, the sending domain, and consent handling are all
  future decisions — this file chooses none of them.
- **Post journals, move stock, create invoices, or change an organization's
  entitlement or module state.**

### 2.3 Relationships (future sketch)

- One Campaign → zero or more Segments (audience definition); one Segment →
  zero or more Campaigns that use it. Whether a segment is CRM-owned or
  Party-owned is undecided (D-CRM-9).
- One Campaign → zero or more Enrolments; one Enrolment → exactly one
  addressee — a Lead **or** a Party, never both, never neither (by analogy
  with canonical CRM R11; the future spec must confirm this rule).
- One Enrolment → zero or more Sends; one Send → zero or more Tracking
  events.
- A Lead records its source today as a fixed `LeadSource` value (canonical
  spec §5.2: `WEBSITE`, `REFERRAL`, `WALK_IN`, `PHONE`, `SOCIAL`, `EVENT`,
  `OTHER`). Campaign attribution in future would mean: a Lead created from a
  campaign link / form records that campaign as its source, in addition to
  (not instead of) the fixed source list. Whether that is a new source value,
  a separate `campaign_id` reference, or both, is a future decision. **No
  change to `LeadSource` is authorised by this file.**
- An Opportunity's win / loss is a CRM state change only (§9 of the canonical
  spec). Campaign influence on an Opportunity would be reporting-only
  attribution, never a trigger for a Sales document.

### 2.4 Invariants (future — to be confirmed at promotion)

No campaign invariant is in force in v1. The following are the invariants a
future implementable spec is expected to confirm (from `../README.md` and the
canonical spec), not invariants this file creates:

- Every campaign row would carry a non-null `organization_id`, and every
  query would be scoped by it (cf. INV-CRM-5).
- Disabling the campaign area would never delete campaign data (cf. INV-CRM-7,
  R14).
- Campaigns would work with Sales disabled (cf. INV-CRM-8); a campaign send
  MUST NOT require Sales.
- Money, if a campaign ever carries a budget or cost, would be `bigint` minor
  units plus `currency_code`, with no FX conversion (cf. INV-CRM-6, R4).
  No budget / cost field is specified here.

---

## 3. Lifecycle and status model (future sketch only)

No lifecycle exists in v1. The statuses below are a **discussion sketch** for
the future spec author; they are not states any code may implement, and the
future spec is free to replace them.

- Campaign (sketch): `DRAFT` → `SCHEDULED` → `SENDING` → `SENT` /
  `COMPLETED`; `PAUSED` from `SCHEDULED` / `SENDING`; `CANCELLED` from
  `DRAFT` / `SCHEDULED` / `PAUSED`. A sent campaign would be terminal except
  for reporting.
- Enrolment / recipient (sketch): `PENDING` → `SENT` → `DELIVERED` /
  `BOUNCED`; `UNSUBSCRIBED` and `SUPPRESSED` as terminal suppression states
  that block all future sends to that addressee.
- Send / sequence step (sketch): `QUEUED` → `SENT` → `DELIVERED` / `FAILED`
  (retry policy undecided — a future decision, not specified here).

Unsubscribe and bounce handling are the only lifecycle points this file
insists on for the future: an unsubscribe MUST suppress future sends to that
addressee across all campaigns in the organization, and a hard bounce MUST
suppress future sends to that address. The mechanism (platform-level
suppression list vs campaign-owned flag) is undecided.

---

## 4. Business rules (future sketch — none in force in v1)

There are **no** normative business rules for campaign in v1. The candidate
rules below are prompts for the future spec author, numbered `CAM-R#` so they
cannot be confused with the canonical CRM rules R1–R15:

- **CAM-R1 (candidate)** — Tenant isolation: every campaign read and write
  scoped by `organization_id`, from the authenticated session.
- **CAM-R2 (candidate)** — No send without consent / suppression check: a
  send MUST be refused for an unsubscribed, bounced, or suppressed addressee.
- **CAM-R3 (candidate)** — Audience is a snapshot plus a rule: sending to a
  segment MUST resolve the segment at send time and record exactly who was
  addressed; later segment changes MUST NOT rewrite send history.
- **CAM-R4 (candidate)** — No silent status writes: campaign status changes
  only through lifecycle methods, never by a generic `PATCH` of a status
  field (cf. canonical R10).
- **CAM-R5 (candidate)** — Every send and every status change is audited,
  with actor, organization, record id, previous and new values, and no
  personal data in log metadata (cf. canonical R15).
- **CAM-R6 (candidate)** — A campaign send MUST NOT create a Sales document,
  invoice, journal, or stock movement.

None of CAM-R1–CAM-R6 is approved, and none may be cited as a requirement
until a promoted spec adopts it.

---

## 5. Database design (deferred schema sketch only)

**No migration. No table creation. No seeding.** This section is a sketch of
what a future spec *might* name, so the future author can see the shape that
was in mind. Naming a table here does not reserve the name, and no agent may
create any of these tables, or reference them from code, on the basis of this
file.

| Proposed name only — DO NOT CREATE | Sketch purpose and key fields (indicative only) |
|---|---|
| `crm_campaigns` | `id`, `organization_id`, `name`, `goal` (text), `status`, `scheduled_at`, `created_at`, `updated_at`, `deleted_at`. |
| `crm_campaign_segments` | Only if CRM (not Party) owns segments — **undecided, D-CRM-9**. `id`, `organization_id`, `name`, audience rule (format undecided). |
| `crm_campaign_enrolments` | `id`, `organization_id`, `campaign_id`, `lead_id` XOR `party_id` (soft reference to Party — no DB FK into Party tables), send / suppression state. |
| `crm_campaign_sends` | `id`, `organization_id`, `campaign_id`, `enrolment_id`, template reference, `sent_at`, delivery outcome. |
| `crm_campaign_events` | `id`, `organization_id`, `send_id`, `type` (`DELIVERED` \| `OPENED` \| `CLICKED` \| `BOUNCED` \| `UNSUBSCRIBED` \| `COMPLAINED`), `occurred_at`. |

Constraints the future spec is expected to consider (not imposed here):
one addressee per enrolment (cf. §2.3); soft references to Party, never a DB
foreign key into Party tables (cf. canonical spec §5.1); `organization_id`
non-null on every row; soft delete via `deleted_at`; money (if any) as
`bigint` minor units. One logical change per migration; never hand-edit
generated SQL — per `../README.md` and the canonical spec §5.6, when (and
only when) a migration is eventually authorised.

---

## 6. Contracts and API (future sketch only)

**No routes exist in v1. No endpoints are specified.** The sketch below shows
the shape a future API *might* take, under the canonical route prefix
convention (`/organizations/{orgId}/crm/…`, canonical spec §6.1, ⚠ verify at
promotion). It is not an API contract.

| Future endpoint (sketch — DO NOT IMPLEMENT) | Purpose (future) | Permission (sketch — DO NOT REGISTER) |
|---|---|---|
| `GET /organizations/{orgId}/crm/campaigns` | List campaigns. | `list:campaign` (planned) |
| `POST /organizations/{orgId}/crm/campaigns` | Create a campaign (draft). | `create:campaign` (planned) |
| `GET /organizations/{orgId}/crm/campaigns/{id}` | Get one campaign (with audience summary). | `read:campaign` (planned) |
| `POST /organizations/{orgId}/crm/campaigns/{id}/schedule` | Schedule a draft campaign. | `update:campaign` (planned) |
| `POST /organizations/{orgId}/crm/campaigns/{id}/send` | Send / start sending. | `update:campaign` (planned) |
| `POST /organizations/{orgId}/crm/campaigns/{id}/cancel` | Cancel a draft / scheduled campaign. | `update:campaign` (planned) |
| `GET /organizations/{orgId}/crm/campaigns/{id}/recipients` | List enrolments and their send state. | `list:campaign` (planned) |
| `GET /organizations/{orgId}/crm/campaigns/{id}/events` | List tracking events. | `list:campaign` (planned) |

Service methods, Zod schemas, DTOs, error codes (`UPPER_SNAKE`, e.g. a future
`CAMPAIGN_NOT_FOUND`), and idempotency rules are all **unspecified** and must
be written from scratch by the future spec author. No campaign error code
exists in v1 and none may be added by citing this file.

**No global AC/R applies to campaign implementation in v1** — restated here
because §6 is where an implementer would look for it: there is no campaign
implementation in v1, so no acceptance criterion and no business rule governs
one.

---

## 7. UI (future sketch only)

No screens exist in v1. A future UI *might* include, under the canonical
feature-folder convention (`features/crm-module`, canonical spec §7):

- A campaign list (name, status, audience size, sent / delivered / opened
  counts, scheduled date), with an empty state such as "No campaigns yet".
- A campaign detail: audience definition, content/template reference,
  schedule, send history, tracking summary, and the suppression list.
- A campaign builder: name, goal, audience (segment picker), content, and
  schedule — draft-only until scheduled.
- A recipient view: who was addressed, per-recipient delivery state, and
  unsubscribe / bounce flags.
- Copy keys in a future `campaign` (or `crm`) locale namespace, English and
  Arabic parity, RTL behaviour — per `../README.md`; no keys are defined here.

The UI is a usability layer only; every future server operation remains
protected by the module gate and permissions (§8).

---

## 8. Permissions (future sketch only — nothing registered)

**No campaign permission exists in v1. No registry entry exists or may be
added.** The sketch below is the shape a future registry entry *might* take;
it is not a proposal to register it.

| Resource (planned) | Actions (planned) | Meaning (future) |
|---|---|---|
| `campaign` | `list:campaign`, `create:campaign`, `read:campaign`, `update:campaign`, `delete:campaign` | `delete:campaign` would be soft-delete only; deleting a sent campaign MUST NOT delete its send / tracking history. |

Default grants for built-in roles are **undecided** and must be proposed by
the future spec (P0 of that work must confirm against how built-in roles hold
the closest business resource, per the canonical spec §8 pattern). The module
gate runs before any permission check. Portal users are out of scope for the
future sketch unless a later decision adds them.

---

## 9. Accounting and inventory effects

**None — now or in future.**

- A campaign MUST NOT post journal entries, create invoices, credit notes,
  payments, or receivables.
- A campaign MUST NOT reserve, issue, receive, or move stock.
- A campaign send, open, click, or unsubscribe MUST NOT create a Sales
  document of any kind.
- If a future integration is ever approved (e.g. campaign-attributed revenue
  reporting), it MUST be specified as a new, explicit integration section in
  the promoted spec — event or service call, idempotency key, and the exact
  effect — and MUST NOT be added silently inside a send method (cf. canonical
  spec §9).

---

## 10. Reporting and reconciliation (future sketch only)

No reports exist in v1. A future implementation *might* report:

- **Delivery funnel by campaign:** sent → delivered → opened → clicked,
  plus bounced, unsubscribed, and complained counts.
- **Attribution:** Leads created and Opportunities won where the Lead's
  campaign source is this campaign (see §2.3) — reporting-only, never a
  trigger for a commercial document.
- **Suppression list:** unsubscribed / bounced addressees per organization,
  and whether each suppression is still in force.
- **Audience reconciliation:** enrolments recorded at send time vs the
  segment as currently defined — the send-time snapshot is the record; the
  segment is not re-resolved for history.

Reports MUST respect module access and organization scoping, and MUST NOT
include personal data beyond what the viewer is permitted to read on the
underlying records (cf. canonical spec §10). No reporting table or snapshot
is specified here.

---

## 11. Acceptance criteria (PLANNED — none testable in v1)

Numbered `CAM-AC1…`. Each is **PLANNED**: it describes what a future
implementation would have to demonstrate, and maps to a test that does not
exist and must not be written in v1. There is **no** `TEST-PLAN.md` for
campaign.

| ID | Criterion (PLANNED) | Maps to |
|---|---|---|
| CAM-AC1 | A user with `create:campaign` can create a campaign in `DRAFT`; no send, no enrolment, and no Party write occurs on creation. | §2, §6 |
| CAM-AC2 | A campaign cannot be sent to an unsubscribed or hard-bounced addressee; the send is refused / suppressed for that addressee and the suppression is recorded. | CAM-R2 |
| CAM-AC3 | Sending a campaign records exactly the addressees resolved at send time; later segment changes do not rewrite send history. | CAM-R3 |
| CAM-AC4 | A Lead created from a campaign link records that campaign as its attribution source, without changing the fixed `LeadSource` list by stealth and without creating a Party. | §2.3 |
| CAM-AC5 | A user from organization A cannot read, list, or send organization B's campaigns (404 / empty). | CAM-R1 |
| CAM-AC6 | With the campaign area disabled, writes are rejected, data is retained, and re-enabling restores the exact prior state. | §2.4 |
| CAM-AC7 | With Sales disabled, the full campaign flow (create → schedule → send → track) works end to end; no Sales document is created. | §9 |
| CAM-AC8 | Every campaign status change and every send writes an audit entry with actor, organization, previous and new values; audit metadata contains ids and field names only. | CAM-R5 |

CAM-AC1–CAM-AC8 are **not** acceptance criteria for v1. They become criteria
only when a promoted spec adopts them (see §12).

---

## 12. Implementation tasks (none in v1)

There are **no** implementation tasks, phases, or gates for campaign in v1.
The table below is the **promotion checklist**: what must happen before
campaign becomes implementable at all. Until every row is satisfied, §11
stays PLANNED and §§5–8 stay sketches.

| # | Precondition | Done when |
|---|---|---|
| 1 | **Owner demand.** A product owner asks for campaigns / marketing automation explicitly, with a named use case (not "someday"). | A dated, attributed request exists; D-CRM-11 is re-opened on that basis. |
| 2 | **D-CRM-11 decided.** The decision in §14 is resolved (in scope, with a scope statement) — not left OPEN while work starts. | Decision recorded with rationale; this file's status changes from `Planned` to `Proposed` as a new, implementable spec. |
| 3 | **Party tags / segmentation decided (D-CRM-9).** Audience building depends on it: CRM-owned segments, Party-owned segments, or a third shape. | D-CRM-9 resolved; §2.1 ownership is no longer "undecided". |
| 4 | **Email / notification infrastructure decided.** Sending provider, sending domain, consent and suppression handling, and bounce/unsubscribe ingestion are chosen at platform level — not invented inside the campaign module. | Platform decision recorded; campaign spec references it instead of choosing a provider. |
| 5 | **Separate spec approval.** A new, implementable campaign spec is written from `docs/templates/MODULE-SPEC.md` (§§0–14, full), reviewed, and approved — this planned file is **not** that spec and must not be promoted by editing its status line alone. | Approved spec exists; it defines real R# rules, real AC# criteria, a real TEST-PLAN.md, and real phases with gates. |
| 6 | **CRM v1 shipped and stable.** Campaign work starts only after the v1 CRM (Leads, Opportunities, Activities) has passed its gates — campaign must not be built on an unproven CRM core, and must not delay v1. | Canonical CRM spec §12, gate G5, is green. |
| 7 | **Quotations boundary confirmed (D-CRM-10 context).** Campaign-attributed revenue reporting must not become a back door to quoting inside CRM. | D-CRM-10 outcome recorded in the promoted spec; §9 restated there. |

If any row is not satisfied, the correct action is to leave this file as
`Planned` and do nothing else.

---

## 13. Repository checks before implementation (future — do not run in v1)

P0 of the *future* promoted spec MUST confirm each of these against the
repository as it is at that time — this file does not assert them, it lists
them as checks for that future work:

1. The `crm` product module registration and the permission-registry mechanism
   (how a new `campaign` resource would be added — enum vs text, migration
   vs seed).
2. The route prefix and organization-segment convention (§6.1 of the
   canonical spec, ⚠ verify).
3. The module-gate mechanism and how a not-yet-registered sub-area is handled.
4. The Party service surface available for audience building: how segments /
   tags (D-CRM-9) are queried, and what `assertActiveRole` covers.
5. The platform notification / email infrastructure: send API, delivery and
   bounce webhooks, suppression-list ownership, and rate limits.
6. The audit / activity-log mechanism: how entries are written and what
   metadata is allowed.
7. The `Result` / `fail` / `handleResult` pattern, closure-based module
   factories, and the no-`any` rule in the server package (as at promotion).
8. The web conventions for a new feature area, and the i18next locale setup
   for a new namespace.
9. Whether a `validate:modules` task and import-boundary lint exist in CI at
   that time, and what they check.
10. The status of the Modular Multi-Industry Platform spec (PR #226) at that
    time, and of PLATFORM-ADMIN-SPEC §1.2 — re-check both and record any
    conflict with the promoted spec.

---

## 14. Decisions to preserve

### 14.1 Open decisions

| ID | Decision | Status | Safe v1 interim (does not pre-empt the decision) |
|---|---|---|---|
| D-CRM-11 | Campaigns / marketing automation and support ticketing: in CRM scope, or planned only? | **OPEN** | **Planned only.** Both are out of v1 (canonical CRM spec §1.2; PLATFORM-ADMIN-SPEC §1.2). No tables, routes, or permissions for them. This file is the campaign half of that record; ticketing has no file of its own in this split. |
| D-CRM-9 | Contact persons, tags, and segmentation: in CRM, or deferred to Party? | **OPEN** | Deferred to Party. CRM stores only the Lead contact snapshot (canonical spec §2.1); no tags, contact-person, or segmentation tables in v1. Campaign audience building depends on this decision (§12, row 3) — a future campaign spec MUST NOT assume CRM owns segments. |
| D-CRM-10 | Quotations: estimate-only fields in CRM, or a separate sales-quotation module? | **OPEN** | No quotation fields in CRM. Quoting, orders, and invoices live in Sales (canonical spec §9). Campaign-attributed revenue reporting (§10) MUST NOT become quotation functionality; confirm at promotion (§12, row 7). |

### 14.2 Decisions already made (preserve them)

- Campaigns / marketing automation are **out of v1**; this file is planned-only
  (canonical spec §1.2, §14.3 D-CRM-11).
- Support ticketing is likewise planned only and is **not** specified here.
- No global AC/R applies to campaign implementation in v1 (§0, §6).
- CRM v1 is Leads, Opportunities, and Activities only; a won opportunity is a
  CRM state change only and creates no Sales document (canonical spec §9,
  INV-CRM-8).
- Party is the only customer identity; CRM never queries Party tables directly
  (INV-CRM-2, INV-CRM-3) — referenced from `../README.md`, not restated as a
  campaign rule.
- Money is `bigint` minor units + `currency_code`; no float money, no FX in v1
  (INV-CRM-6, R4) — referenced from `../README.md`.
- The Modular Multi-Industry Platform spec v0.2 (PR #226) is **Proposed, not
  merged**; this file does not depend on its merge.

---

*End of CRM Campaign specification — v0.1 (Planned), Avuny-Bot-005, 2026-11-29.
Local draft only. No GitHub branch, file, or PR was created for this draft.*
