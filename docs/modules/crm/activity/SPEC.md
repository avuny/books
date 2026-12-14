# Activity — Implementation Specification (CRM split)

| | |
|---|---|
| Version | 0.1 · 2026-11-29 |
| Status | Proposed (split draft) |
| Owner | Avuny-Bot-005 |
| Parent spec | `../crm/SPEC.md` v0.1 (canonical — **the spec wins on any conflict**) |
| Shared rules | [`../README.md`](../README.md) (crm-split shared rules: global R1–R15, AC1–AC14, D-CRM-1..D-CRM-11) |
| Companion | `PROGRESS.md` · `IMPLEMENTATION-PLAN.md` · `TEST-PLAN.md` (this folder) |
| Scope | **Activities & follow-ups only** — `crm_activities`, `crm_activity` permissions, activity endpoints, timeline + follow-ups UI |

> **Activities record what happened and what happens next — and nothing else.**
> An activity is a dated interaction or follow-up attached to exactly one Lead or
> one Opportunity. Completing a follow-up never moves the pipeline: the parent
> Lead's status and the parent Opportunity's stage change only through their own
> explicit, audited lifecycle actions.

## 0. Reading order for agents

Every applicable `AGENTS.md` (`packages/db`, `packages/contracts`, `apps/server`
modules, `apps/web`) → [`../README.md`](../README.md) (shared rules) →
canonical `../crm/SPEC.md` (§§0–2, then §3.5, §5 `crm_activities`, §6.2/§6.4
activity rows, §8 `crm_activity`) → this file (the section for the current
phase, then §12) → `PROGRESS.md`.

**Precedence.** (1) The nearest `AGENTS.md`; (2) canonical `../crm/SPEC.md`;
(3) [`../README.md`](../README.md); (4) this split spec; (5) the closest
existing module (`party`, then `sales-order`). Where this spec leaves a
project-specific detail open, copy the repository. Any conflict with the
canonical spec: **stop and ask**; do not work around it. Split additions that
go beyond the canonical spec are marked **Split addition** and listed in §14 —
they are proposals to confirm at gate ACT-G0, not canonical requirements.

**Notation.** MUST / SHOULD / MAY are normative. IDs in this split are
namespaced: rules `ACT-R#`, acceptance criteria `ACT-AC#`, tasks `ACT-P#-##`,
gates `ACT-G#`, split decisions `ACT-D#`. Global ids (`R#`, `AC#`, `D-CRM-#`,
`INV-CRM-#`) are the canonical spec's and are used only in mapping tables.
Error codes are `UPPER_SNAKE` (§6.5).

**Rules for the implementing agent**

1. Work in phase order (§12). Do not start a phase until the previous gate is green.
2. After every task update `PROGRESS.md`: tick the box, record evidence (command + result), set *Next action*.
3. Never: hand-edit generated SQL or a committed migration; edit `routeTree.gen.ts`; use `any`; import `zod` (use `@avuny/zod`); deep-import across packages or features; query Party tables from another module; delete, skip or weaken a test to make it pass.
4. Stay in scope (§1.2). Do not refactor Leads, Opportunities, or unrelated modules. Parent Lead/Opportunity behaviour lives in their own splits; this split only reads parents (existence + ownership) through the CRM service.
5. Record every decision, deviation and blocker in `PROGRESS.md`.
6. This spec is **Proposed**. Nothing in it is approved until the ACT-G0 gate (§12) records the decision.

---

## 1. Goals and non-goals

### 1.1 Goals

1. Give every Lead and Opportunity a complete, auditable history: every call, email, meeting and note, in one timeline, in chronological order.
2. Make follow-ups reliable: a TASK has a due date, one assignee, and an overdue state derived from the clock — never from a background writer.
3. Make completing a follow-up a one-step, in-place action that never moves the pipeline (ACT-R3).
4. Chain follow-ups: completing a TASK MAY create exactly one next TASK, linked by `follow_up_activity_id`, so a thread of follow-ups is traceable.
5. Compose with the platform, not duplicate it: one permission registry, one activity log, one module gate, and reminders only through the platform jobs contract (no second scheduler).

### 1.2 Non-goals (v1)

- A separate task / follow-up module or table. Follow-ups are `crm_activities` of type `TASK` (D-CRM-3).
- Calendar invites, email sending, or any notification transport. Reminders go through the platform jobs contract only (§3.6); CRM owns no scheduler, cron, or polling loop.
- Team assignment, round-robin, or territory routing (D-CRM-6). One assignee per activity.
- Tags, contact persons, or segmentation on activities (D-CRM-9, deferred to Party).
- Marketing automation, email campaigns, or sequences.
- Any accounting or inventory effect (§9). Completing an activity creates no Sales document, invoice, journal, or stock movement.
- Changing a Lead's status or an Opportunity's stage. Activities never do that (ACT-R3).

### 1.3 Relationship to the canonical CRM spec

This split covers exactly the activity slice of canonical SPEC v0.1: §2.1/§2.3
(Activity entity, one-parent rule), §3.5 (activity lifecycle), §5
(`crm_activities` table, §5.4 follow-ups), §6.2/§6.4 (activity service methods
and endpoints), §7 (timeline + follow-ups view), §8 (`crm_activity` resource),
§10 (follow-up queue reporting), §11 AC9 (and the activity parts of AC11/AC12/AC14).
Lead, Opportunity, pipeline, conversion and Sales-handoff behaviour are **not**
in this split.

---

## 2. Domain model and boundaries

### 2.1 Entities (this split)

| Entity | Owns | Description |
|---|---|---|
| **Activity** | CRM | A dated interaction or follow-up attached to exactly one Lead **or** one Opportunity: `CALL`, `EMAIL`, `MEETING`, `NOTE`, or `TASK`. A `TASK` is a follow-up: required `due_at`, one assignee, `completed_at` set on completion. |

### 2.2 What this split owns and must not touch

This split **owns**: `crm_activities` — its rows, invariants, completion/cancellation transitions and audit entries.

It **must not**:

- **Create, update or delete Leads or Opportunities.** Parent existence and same-organization ownership are checked through the CRM Lead/Opportunity service (same module, service boundary); an activity MUST NOT write to `crm_leads` or `crm_opportunities` (ACT-R3).
- **Query Party tables directly.** No Party reads at all in this split: activities have no Party link. (INV-CRM-2, referenced from [`../README.md`](../README.md).)
- **Write to Sales, Inventory, Purchasing or Accounting tables**, or call their private services/repositories. (INV-CRM-4.)
- **Post journals, move stock, create invoices, or change an organization's entitlement or module state.**
- **Run its own scheduler.** Reminders are platform jobs (§3.6).

### 2.3 Relationships

- One Lead / Opportunity → zero or more Activities. An Activity MUST reference exactly one parent — a Lead **or** an Opportunity, never both, never neither (CHECK, ACT-R2 → R11).
- One Activity → zero or one follow-up Activity: `follow_up_activity_id` is a nullable self-reference, set only when a follow-up TASK is created from this activity (see §3.5). A follow-up MUST share the source activity's `organization_id` and parent, and MUST be of type `TASK` (ACT-R9).
- One Activity → one assignee (`assignee_id`, a user in the organization). Single assignee in v1 (D-CRM-6, ACT-R8).
- One Activity → one creator (`created_by`, a user in the organization). Creator and assignee MAY differ.

### 2.4 Invariants (activity slice)

| ID | Invariant |
|---|---|
| ACT-INV-1 | Every `crm_activities` row carries a non-null `organization_id`, and every query is scoped by it (→ R1, INV-CRM-5). |
| ACT-INV-2 | Exactly one parent per activity, enforced by DB CHECK and service validation (→ R11). |
| ACT-INV-3 | Completing, creating, cancelling or missing a TASK never changes a parent's status/stage (→ R12). |
| ACT-INV-4 | Activity status changes only through `complete` / `cancel` (→ R10). There is no status column: status is derived from `completed_at` / `cancelled_at` (§3.2). |
| ACT-INV-5 | Disabling the CRM module never deletes activity data (§3.4, → R14). |
| ACT-INV-6 | Activities are never hard-deleted; `delete` sets `deleted_at` only (§5.5). |

---

## 3. Lifecycle and status model

### 3.1 Status values (derived, not stored)

| Status | Meaning | Derivation |
|---|---|---|
| `OPEN` | Not yet done. Only TASKs (and scheduled interactions, §3.3) are ever OPEN. | `completed_at IS NULL AND cancelled_at IS NULL` |
| `COMPLETED` | Done. `completed_at` is set. | `completed_at IS NOT NULL` |
| `CANCELLED` | Called off. `cancelled_at` is set, with the reason in `outcome`. | `cancelled_at IS NOT NULL` |

**Allowed transitions**

```text
OPEN -> COMPLETED   (complete endpoint, §6.3)
OPEN -> CANCELLED   (cancel endpoint, §6.3)
```

`COMPLETED` and `CANCELLED` are terminal: no transition out, and completing or
cancelling twice MUST be rejected with `CRM_INVALID_TRANSITION` (409).
`completed_at` and `cancelled_at` are mutually exclusive (DB CHECK, §5.1).
Status is **derived** from those two columns — there is no stored status field
to drift out of sync (ACT-D1, §14).

### 3.2 Overdue derivation

A TASK is **overdue** when `type = 'TASK' AND status = 'OPEN' AND due_at < now()`.
Overdue is a read-time derivation (a query predicate), never a stored flag and
never written by a background job. The follow-up queue (§7, §10) groups OPEN
TASKs as overdue / due today / due this week by comparing `due_at` to the
current time. `due_at` is `timestamptz`; comparisons use the server clock.

### 3.3 Non-TASK types are records of what happened

`CALL`, `EMAIL`, `MEETING` and `NOTE` record interactions that already happened.
They are created `COMPLETED` — the service sets `completed_at = created_at` at
creation and the API MUST NOT accept a client-supplied `completed_at`.
A future interaction is represented as a `TASK` (e.g. "Call Sara on Tuesday"),
whose `outcome` records what happened when it is completed (ACT-D1, §14).
`due_at` on a non-TASK activity, when supplied, is the time the interaction
happened (defaults to `created_at`); it is never required for non-TASK types.

### 3.4 Module disable / suspension

- Disabling the `crm` product module for an organization MUST preserve all activity data, settings and audit records. **Disable never means delete.** (→ R14, INV-CRM-7.)
- While disabled, activity routes and UI are unavailable and write requests MUST be rejected (`MODULE_NOT_ENABLED` / `CRM_MODULE_DISABLED`, 403). Read access follows the platform's disabled-module policy as defined in the platform spec; this split MUST NOT invent its own read policy.
- While suspended, writes and jobs MUST be blocked; only explicitly approved recovery reads (if any) are allowed, per the platform spec.
- Re-enabling MUST restore the exact prior state, including stored role permissions for `crm_activity`, without rewriting role assignments.

### 3.5 Follow-ups — recorded choice

Follow-ups are **`crm_activities` of type `TASK`**. There is **no separate
follow-up table and no separate task module in v1** (D-CRM-3, canonical §5.4).
Completing a TASK MAY create exactly one follow-up TASK in the same call (see
`complete` in §6.3): the new TASK shares the parent and organization, has its
own `due_at` and assignee (default: the completing user), and the completed
activity's `follow_up_activity_id` is set to it. If a future task module
arrives, migration of `TASK` activities is a separate, explicitly specified
change.

### 3.6 Reminders — platform jobs only

Reminders for due/overdue TASKs are delivered through the platform's scheduled-jobs
contract (platform spec **A6**, referenced from [`../README.md`](../README.md)).
CRM defines **no second scheduler**: no cron, no polling loop, no background
writer that flips rows to overdue. The follow-up queue is a read query (§6.2);
a platform job MAY read it and notify assignees through the platform
notification infrastructure. If the A6 contract is not available at P0, reminders
are deferred and recorded in `PROGRESS.md` — the queue UI and overdue derivation
still ship without them.

---

## 4. Business rules

Namespaced `ACT-R#`, each mapped to its global rule in [`../README.md`](../README.md).
Tests reference the `ACT-R#` ids.

| ID | Rule | Maps to |
|---|---|---|
| ACT-R1 | **Tenant isolation.** Every activity read and write MUST be scoped by `organization_id`. A request MUST NOT read, list, update, delete, complete or cancel an activity belonging to another organization. Service methods MUST receive the organization from the authenticated session, never from a client-supplied tenant id alone. | R1 |
| ACT-R2 | **Exactly one activity parent.** An Activity MUST reference exactly one parent: `lead_id` XOR `opportunity_id`. The database CHECK in §5 enforces this; the service MUST validate it before the first write. The parent MUST exist, not be soft-deleted, and belong to the same organization; otherwise `CRM_LEAD_NOT_FOUND` / `CRM_OPPORTUNITY_NOT_FOUND` (404). | R11 |
| ACT-R3 | **Follow-ups do not drive status.** Completing, creating, cancelling or missing a TASK activity MUST NOT automatically change a Lead's status or an Opportunity's stage. Any status change is an explicit, audited human action on the parent record. | R12 |
| ACT-R4 | **No silent status writes.** Activity status MUST change only through the `complete` / `cancel` endpoints in §6.3. A generic `PATCH` MUST NOT accept `status`, `completed_at` or `cancelled_at`; if one is supplied it MUST be rejected with `CRM_INVALID_TRANSITION` (409). `PATCH` MUST also reject `lead_id`, `opportunity_id` and `type` (immutable after creation) with 422. | R10 (activity part of AC8) |
| ACT-R5 | **Disable never deletes.** Disabling or suspending the CRM module MUST NOT delete, archive-away, or purge any activity row, setting, or audit record. | R14 |
| ACT-R6 | **Every completion / cancellation is audited.** Every `complete` and `cancel` MUST write an activity-log entry with actor, organization, record id, previous value, new value and timestamp, in the same transaction as the state change. Audit metadata MUST contain ids and field names only — no personal data (names, emails, phones) in log metadata. Creation, update and soft-delete SHOULD also write platform activity-log entries per the shared convention (verify the mechanism in P0, §13). | R15 |
| ACT-R7 | **TASK requires a due date.** `due_at` is required when `type = 'TASK'` (DB CHECK `ck_crm_activity_task_due`); a TASK without `due_at` MUST be rejected with `CRM_ACTIVITY_DUE_REQUIRED` (422). A TASK's `due_at` MAY be in the past at creation (an already-overdue follow-up). | AC9 (no global R#) |
| ACT-R8 | **Single assignee.** Every activity MUST have exactly one `assignee_id` (a user of the organization) at creation; it MAY be changed by an authorized user while the activity is OPEN. For a TASK the default assignee is the parent record's owner. | D-CRM-6 |
| ACT-R9 | **Follow-up chain integrity.** `follow_up_activity_id`, when set, MUST reference an activity in the same organization with the same parent and of type `TASK`. A follow-up chain is linear: an activity points to at most one follow-up. | AC9 / D-CRM-3 |
| ACT-R10 | **Soft delete only.** Activities are never hard-deleted in v1; `delete` sets `deleted_at` and hides the row from lists. `get` on a soft-deleted row MUST return 404 (`CRM_ACTIVITY_NOT_FOUND`). Audit entries are never deleted. | §5.5 |

---

## 5. Database design

Columns are indicative. Follow the existing domain-folder schema layout, Drizzle
conventions, and one relations file per domain. `organization_id` is non-null on
every row. This split creates **only** `crm_activities` (in the shared P1
migration with `crm_leads` / `crm_opportunities` per canonical §5.6); it creates
no other table.

### 5.1 Table

| Table | Purpose and key fields |
|---|---|
| `crm_activities` | `id` uuid PK, `organization_id` uuid NOT NULL, `lead_id` uuid FK → `crm_leads.id`, `opportunity_id` uuid FK → `crm_opportunities.id`, `type` text NOT NULL (`CALL` \| `EMAIL` \| `MEETING` \| `NOTE` \| `TASK`), `title` text NOT NULL, `body` text, `due_at` timestamptz (required when `type = 'TASK'`), `completed_at` timestamptz, `cancelled_at` timestamptz, `outcome` text (completion note; for a cancelled TASK, the cancellation reason), `assignee_id` uuid NOT NULL, `follow_up_activity_id` uuid FK → `crm_activities.id`, `created_by` uuid NOT NULL, `created_at`, `updated_at`, `deleted_at`. CHECK `ck_crm_activity_one_parent`: exactly one of `lead_id`, `opportunity_id` is non-null. CHECK `ck_crm_activity_task_due`: `type <> 'TASK' OR due_at IS NOT NULL`. CHECK `ck_crm_activity_completion_exclusive`: `completed_at IS NULL OR cancelled_at IS NULL`. Indexes: `(organization_id, lead_id)`, `(organization_id, opportunity_id)`, `(organization_id, type, due_at)` for the follow-up queue, `(organization_id, assignee_id, due_at)` for the per-assignee queue. |

**Split additions vs canonical §5.1** (ACT-D1, §14; confirm at ACT-G0):
`cancelled_at` (the `CANCELLED` marker for the §3.1 lifecycle),
`assignee_id` (canonical §3.5 requires a TASK assignee; the canonical column
list omits it), and `outcome` / `follow_up_activity_id` (carried over from the
canonical IMPLEMENTATION-PLAN P3-02, which lists them for this table).

### 5.2 Enumerations and constants

- `ActivityType`: `CALL`, `EMAIL`, `MEETING`, `NOTE`, `TASK`.
- `ActivityStatus` (derived, §3.1): `OPEN`, `COMPLETED`, `CANCELLED`.
- All enum-like values live in `@avuny/contracts` as constants; the DB stores
  `text` + named `ck_*` CHECK constraints built from those constants (Party SPEC
  pattern). Do not use `varchar(n)` literals that duplicate limits.

### 5.3 Soft delete and retention

- Lists MUST exclude `deleted_at IS NOT NULL` rows. `get` / `complete` / `cancel`
  on a soft-deleted row MUST return 404 (`CRM_ACTIVITY_NOT_FOUND`).
- Nothing in v1 hard-deletes an activity row. Disabling the module MUST NOT set
  `deleted_at` on any row (ACT-R5).

### 5.4 Migrations

- One logical change per migration; never hand-edit generated SQL or a committed
  migration (AGENTS.md). The P1 migration creates `crm_leads`,
  `crm_opportunities`, `crm_activities` and their indexes/checks; this split
  contributes only the `crm_activities` part of that migration.

---

## 6. Contracts and API

### 6.1 Route prefix — ⚠ verify

Endpoints live under `/organizations/{orgId}/crm/activities…` (per the canonical
spec §6.1). **⚠ verify in P0:** confirm against `apps/server` AGENTS.md and the
closest existing module whether the organization segment is `{orgId}` in the path
or resolved from the session. If the repository convention differs, follow the
repository, record the deviation in `PROGRESS.md`, and update this section — do
not invent a second routing convention.

All endpoints are permission-checked and module-gated (`requireModule('crm')` —
once registered, INV-CRM-1). The module gate runs before the permission check.
Error responses use the repository's `Result` / `fail` / `handleResult` conventions.

### 6.2 Service methods (mandatory)

The activity service MUST expose these **six methods** plus the two lifecycle
methods in §6.3. All service methods MUST be closure-based module factories (no
service classes), organization-scoped, and MUST enforce the target module's
active state at the application-service boundary — route middleware alone is
insufficient.

- `createActivity(input)` → `ActivityDto`. Enforces ACT-R2 (exactly one parent, parent exists + same org), ACT-R7 (TASK requires `due_at`), ACT-R8 (assignee; default = parent owner for TASK). Non-TASK types are created `COMPLETED` (§3.3). `follow_up_activity_id` MUST NOT be accepted on create; it is set only by `complete` (§6.3).
- `getActivity(id)` → `ActivityDto` (404 if soft-deleted or other-org).
- `listActivities(query)` → offset-paginated list; filters: `lead_id` / `opportunity_id` (at most one; both supplied → 422), `type`, `assignee_id`, `completed` (true/false), `overdue` (true → OPEN TASKs with `due_at < now()`), `due_from` / `due_to`, search on title/body. Default sort `created_at` desc (timeline); when `overdue` / due-range filters are used, sort `due_at` asc (overdue first).
- `listActivityOptions(query)` → cursor-paginated `{ id, name }` options (name = `title`) for reusable selectors (e.g. follow-up pickers).
- `updateActivity(id, patch)` → `ActivityDto`. Updatable while OPEN: `title`, `body`, `due_at`, `assignee_id`. MUST NOT accept `status`, `completed_at`, `cancelled_at` (ACT-R4 → 409), nor `lead_id`, `opportunity_id`, `type` (immutable → 422). Updating a `COMPLETED` / `CANCELLED` activity MUST be rejected with `CRM_INVALID_TRANSITION` (409), except correcting `outcome` is NOT allowed either — the record is closed; use a new NOTE activity instead.
- `deleteActivity(id)` → void. Soft-delete only (ACT-R10). MUST be rejected for no activity state — any OPEN / COMPLETED / CANCELLED activity MAY be soft-deleted.

### 6.3 Lifecycle methods

| Method | From → To | Guards |
|---|---|---|
| `completeTask(activityId, { outcome?, follow_up? })` | `OPEN` → `COMPLETED` | TASK only; otherwise `CRM_INVALID_TRANSITION` (409). Sets `completed_at = now()` and `outcome` when supplied. If `follow_up` is supplied, creates exactly one follow-up TASK (same parent + organization, its own `due_at` required, assignee defaults to the completing user) in the same transaction and sets `follow_up_activity_id`. MUST NOT change parent status/stage (ACT-R3). Audited (ACT-R6). |
| `cancelActivity(activityId, { reason? })` | `OPEN` → `CANCELLED` | TASK only; otherwise `CRM_INVALID_TRANSITION` (409). Sets `cancelled_at = now()` and stores `reason` in `outcome` when supplied. MUST NOT change parent status/stage (ACT-R3). Audited (ACT-R6). |

Every lifecycle method MUST write an audit entry (ACT-R6) in the same transaction
as the state change. Completing or cancelling an already `COMPLETED` /
`CANCELLED` activity MUST fail with `CRM_INVALID_TRANSITION` (409) — completion
is not idempotent-replay.

### 6.4 Endpoints

| Endpoint | Purpose | Permission |
|---|---|---|
| `GET /organizations/{orgId}/crm/activities` | Offset-paginated activity list (filter by parent, type, assignee, completed, overdue). | `list:crm_activity` |
| `GET /organizations/{orgId}/crm/activities/options` | Cursor-paginated `{ id, name }` options. | `list:crm_activity` |
| `POST /organizations/{orgId}/crm/activities` | Create an activity (incl. TASK follow-ups). | `create:crm_activity` |
| `GET /organizations/{orgId}/crm/activities/{id}` | Get one activity. | `read:crm_activity` |
| `PATCH /organizations/{orgId}/crm/activities/{id}` | Update an activity (no status/completed_at/cancelled_at, ACT-R4; no parent/type change). | `update:crm_activity` |
| `DELETE /organizations/{orgId}/crm/activities/{id}` | Soft-delete an activity. | `delete:crm_activity` |
| `POST /organizations/{orgId}/crm/activities/{id}/complete` | `completeTask` (TASK only; optional `outcome` + `follow_up`). | `complete:crm_activity` |
| `POST /organizations/{orgId}/crm/activities/{id}/cancel` | `cancelActivity` (TASK only; optional `reason`). | `complete:crm_activity` |

**Split additions vs canonical §6.4** (ACT-D2/D3, §14; confirm at ACT-G0):
canonical §6.4 lists only list / create / complete for activities. This split
adds `get`, `options`, `PATCH`, `DELETE` and `cancel` to match the standard
resource pattern (canonical §6.2) and the `OPEN → COMPLETED / CANCELLED`
lifecycle (§3.5), and assigns `complete` / `cancel` to a dedicated
`complete:crm_activity` action instead of canonical `update:crm_activity`. If
the owner rejects the dedicated action, `complete` / `cancel` fall back to
`update:crm_activity` and the registry drops the extra action — no endpoint
shape changes.

Each server resource module follows the repository convention of an offset-paginated
list endpoint and a cursor-paginated options endpoint, both permission-checked.
`POST`/`PATCH` bodies are validated by `@avuny/contracts` Zod schemas; validation
failures are 422 with the repository's error shape.

### 6.5 Error codes

| Code | When | HTTP |
|---|---|---|
| `CRM_ACTIVITY_NOT_FOUND` | Activity missing, soft-deleted, or other-org. | 404 |
| `CRM_LEAD_NOT_FOUND` | Parent Lead missing, soft-deleted, or other-org. | 404 |
| `CRM_OPPORTUNITY_NOT_FOUND` | Parent Opportunity missing, soft-deleted, or other-org. | 404 |
| `CRM_ACTIVITY_PARENT_REQUIRED` | Activity with zero or two parents (ACT-R2). | 422 |
| `CRM_ACTIVITY_DUE_REQUIRED` | TASK without `due_at` (ACT-R7). **Split addition:** canonical §6.5 names no code for this; PLAN P3-01 suggests `ACTIVITY_DUE_REQUIRED` — this split uses the `CRM_` prefix convention. Confirm at ACT-G0. | 422 |
| `CRM_INVALID_TRANSITION` | Complete/cancel on a non-TASK or non-OPEN activity; completing/cancelling twice; a status/completed_at/cancelled_at field supplied to a generic update (ACT-R4). | 409 |
| `CRM_MODULE_DISABLED` | Activity write while the module is disabled/suspended for the organization. | 403 |
| `MODULE_NOT_ENABLED` | Platform module-gate rejection (shared platform code). | 403 |

Do not leak another tenant's data in any error message. Do not expose Party
internals in activity errors.

---

## 7. UI

- Feature folder: `features/activity-module` (flat convention `features/<resource>-module`, with forms, list, timeline and `index` exports; canonical PLAN §7). Routes: `/crm/follow-ups`; the activity timeline is embedded in the Lead detail (`/crm/leads/{id}`) and Opportunity detail (`/crm/opportunities/{id}`), which are owned by their own splits — this split provides the timeline component they render.
- **Activity timeline (lead / deal detail):** chronological list (newest first) of all activities for the parent, grouped by type icon; each entry shows title, body, assignee, due/completed date, outcome when present, and status (OPEN / COMPLETED / CANCELLED, overdue highlighted). Create-activity form is inline on the detail page with the parent pre-filled.
- **Follow-ups view (`/crm/follow-ups`):** TASK activities across Leads and Opportunities, sorted by `due_at` — overdue first, then due today, then due this week, then later. Each row shows the parent (Lead/Opportunity title, linked), title, assignee, due date, and an overdue badge. Completing a TASK happens **in place** (complete button + optional outcome + optional follow-up fields) and MUST NOT navigate away or change parent status (ACT-R3).
- **Create flow:** from a detail page (parent fixed) or from the follow-ups view (parent picked via the Lead/Opportunity options endpoints). Type picker (`CALL` / `EMAIL` / `MEETING` / `NOTE` / `TASK`); `due_at` required and visibly marked so when `TASK` is chosen; assignee defaults to the parent owner.
- **Complete / cancel flows:** complete dialog (outcome note, optional "create follow-up" with title + due date); cancel dialog (optional reason). Both are explicit user actions; neither offers a parent status/stage change.
- Copy keys live in the `crm` namespace of `@avuny/contracts` locales, English and Arabic parity, correct RTL behaviour. Dates render in the user's locale; emails, phones and URLs render `dir="ltr"` / `<bdi>` with `text-start` (Party SPEC pattern).
- Use the existing `@workspace/ui` conventions (shadcn on Base UI; use `render`, not `asChild`), semantic theme tokens, and dark-mode support. Sidebar entries and route registration derive from the filtered catalog (active modules only); the CRM entries MUST NOT render when the module is disabled.
- The UI is a usability layer only. Every server operation remains protected (§6.1).

---

## 8. Permissions

**Proposed** registry entries for the `crm_activity` resource (to be added in P0;
they do not exist on `dev` yet — INV-CRM-1):

| Resource | Actions | Meaning |
|---|---|---|
| `crm_activity` | `list:crm_activity`, `create:crm_activity`, `read:crm_activity`, `update:crm_activity`, `delete:crm_activity`, `complete:crm_activity` | `delete:crm_activity` is soft-delete only. `complete:crm_activity` gates the `complete` and `cancel` endpoints (§6.4, ACT-D3). |

- Permission definitions are generated from the active resource catalog. The role editor displays only permissions for active modules; permissions already assigned for a disabled module remain stored but inert, and re-enabling restores them without rewriting role assignments.
- **Proposed default grants for built-in roles** (P0 must confirm against how built-in roles hold the closest business resource, e.g. `item` — Party SPEC A11 pattern): Admin / Owner get all `crm_activity` actions; Sales / Manager get all except `delete:crm_activity`; Viewer / read-only roles get `list:crm_activity` and `read:crm_activity` only. These grants are a proposal, not a claim about existing roles.
- The module gate runs before the permission check. Portal users are out of scope for CRM v1 — no portal activity screens, no own-record activity permissions — unless a later decision adds them.
- The options endpoint (`…/activities/options`) requires `list:crm_activity` (Party SPEC A7 pattern).

---

## 9. Accounting and inventory effects

**None.**

- Activities MUST NOT post journal entries, create invoices, credit notes, payments, or receivables.
- Activities MUST NOT reserve, issue, receive, or move stock.
- Completing or cancelling a TASK MUST NOT create a Sales quote, Sales order, invoice, or delivery, and MUST NOT change any Inventory quantity. Completion is an activity state change only.
- Creating, updating, or deleting an activity MUST NOT create any accounting or inventory side effect.

## 10. Reporting and reconciliation

- **Follow-up queue:** open TASK activities grouped by overdue / due today / due this week, by assignee (and by parent owner). This is the same query as the `/crm/follow-ups` view (§7) — reporting reads it, it does not duplicate it.
- **Activities completed:** count of TASKs completed over a selected period, by assignee and by parent type (Lead vs Opportunity); median time from creation to completion.
- **Overdue load:** count of overdue OPEN TASKs by assignee, and oldest overdue age.
- **Activity volume:** counts by type and by parent, over a selected period.
- Reports MUST respect module access and organization scoping; a user who cannot `list:crm_activity` MUST NOT see activity counts. Reports MUST NOT include personal data beyond what the viewer is permitted to read on the underlying records.
- Reconciliation: all reporting is derived live from `crm_activities` — there is no separate reporting table in v1, so there is nothing to reconcile against. If a reporting snapshot is added later, it MUST be specified with its refresh rule and a reconciliation check.

## 11. Acceptance criteria

Namespaced `ACT-AC#`. Each maps to a test in `TEST-PLAN.md`.

| ID | Criterion | Maps to |
|---|---|---|
| ACT-AC1 | An activity with zero parents or with two parents is rejected (`CRM_ACTIVITY_PARENT_REQUIRED`, 422); a TASK without `due_at` is rejected (`CRM_ACTIVITY_DUE_REQUIRED`, 422); a non-TASK activity is created `COMPLETED` without a client-supplied `completed_at`. | AC9 (ACT-R2, ACT-R7) |
| ACT-AC2 | Completing a TASK sets `completed_at` and does **not** change its parent Lead's status or Opportunity's stage; completing a non-TASK activity, completing twice, or cancelling a non-OPEN activity is rejected (`CRM_INVALID_TRANSITION`, 409); a generic `PATCH` supplying `status`, `completed_at` or `cancelled_at` is rejected (`CRM_INVALID_TRANSITION`, 409) — only the `complete` / `cancel` endpoints change activity status. | AC9 + AC8 (activity part) (ACT-R3, ACT-R4) |
| ACT-AC3 | A user from organization A cannot read, list, update, delete, complete or cancel organization B's activities (all return 404 / empty); a parent from another organization cannot be used as an activity parent (404). | AC11 (ACT-R1, ACT-R2) |
| ACT-AC4 | With the CRM module disabled, activity writes are rejected (`CRM_MODULE_DISABLED`, 403), data is retained, and re-enabling restores the exact prior state (including stored `crm_activity` permissions). | AC12 (ACT-R5) |
| ACT-AC5 | Every `complete` and `cancel` writes an audit entry with actor, organization, record id, previous value and new value; audit metadata contains ids and field names only (no personal data). | AC14 (ACT-R6) |

### Cross-reference to global acceptance criteria

| Global AC | Covered here | Not covered here (other splits) |
|---|---|---|
| AC9 | ACT-AC1, ACT-AC2 (all of it) | — |
| AC11 | ACT-AC3 (activity part) | Lead / Opportunity parts |
| AC12 | ACT-AC4 (activity part) | Lead / Opportunity parts |
| AC14 | ACT-AC5 (activity completion/cancellation part) | Lead / Opportunity transitions, conversion, win/loss |
| AC8 | ACT-AC2 (activity `PATCH` part only) | Lead status / Opportunity stage parts |

## 12. Implementation tasks

Phases with task ids, "done when", and gates. See `PROGRESS.md`. Task ids are
`ACT-P#-##`; gates are `ACT-G#` and map to the global gates `G#` in
[`../README.md`](../README.md). Full task detail, files and gates live in
`IMPLEMENTATION-PLAN.md`.

### P0 — Decisions and verification (gate ACT-G0 → G0)

| ID | Task | Done when |
|---|---|---|
| ACT-P0-01 | Record D-CRM-3, D-CRM-6, D-CRM-9 as OPEN in `PROGRESS.md`; confirm the safe v1 interim for each (§14) with the product owner. Confirm the split additions ACT-D1..ACT-D4 (§14) or drop them. | Decisions table filled, interims confirmed. |
| ACT-P0-02 | Read the nearest `AGENTS.md` files (db, contracts, server, web) and list every convention this split relies on; confirm or correct §6.1 (route prefix), the permission-enum mechanism (incl. the new `complete` action), the module-registration path (INV-CRM-1), the audit/activity-log mechanism, and the platform jobs A6 contract for reminders (§3.6). | A verification note in `PROGRESS.md`; §6.1/§6.4 updated if the repo differs. |
| ACT-P0-03 | Create this folder's `PROGRESS.md` and `TEST-PLAN.md` skeletons. | Files exist, P0 tasks ticked with evidence. |
| ACT-P0-04 | Confirm the `crm_activity` resource registration design (contracts registry + `productModule: 'crm'`) against the on-dev catalog (no `crm` today). | Registration plan recorded; no code written yet. |

**Gate ACT-G0:** D-CRM-3/6/9 interims confirmed, ACT-D1..D4 decided, repository conventions verified, PROGRESS/TEST-PLAN skeletons exist. No phase may start before ACT-G0 is green.

### P1 — Contracts and database (gate ACT-G1 → G1)

| ID | Task | Done when |
|---|---|---|
| ACT-P1-01 | Contracts: `ActivityType`, `ActivityStatus` (derived), Zod schemas, DTOs, error codes (§6.5), locale keys (`crm` namespace, en/ar). | `pnpm typecheck` in contracts passes; locale keys complete. |
| ACT-P1-02 | DB migration (activity part of the shared P1 migration): `crm_activities` + indexes + CHECKs (§5). One logical change, no hand-edited SQL. | Migration applies cleanly. |
| ACT-P1-03 | Registry: add `crm_activity` resource with `productModule: 'crm'` (§8), including the `complete` action (or its fallback, §6.4). | Registry tests pass; catalog shows the activity resource only when CRM is enabled. |

**Gate ACT-G1:** Contracts + migration + registry green; `validate:modules` (if present) passes.

### P2 — Dependency: parent resources (gate ACT-G2 → G2)

Activity has **no build tasks** in P2. It depends on the Lead and Opportunity
splits' P2 gates: parent records must exist and be readable through the CRM
service before activity parent validation (ACT-R2) can be tested end to end.

| ID | Task | Done when |
|---|---|---|
| ACT-P2-01 | Confirm the Lead/Opportunity `get` endpoints (or service methods) that activity parent validation will call, and record their signatures. | Signatures recorded in `PROGRESS.md`; no activity code written in P2. |

**Gate ACT-G2:** Parent `get` surface confirmed; activity work resumes in P3.

### P3 — Server and web: Activities and follow-ups (gate ACT-G3 → G3)

| ID | Task | Done when |
|---|---|---|
| ACT-P3-01 | Activity service: `createActivity`, `getActivity`, `listActivities`, `listActivityOptions`, `updateActivity`, `deleteActivity`, `completeTask`, `cancelActivity`; ACT-R2/R3/R4/R7/R8/R9 enforcement. | Unit tests for ACT-R2/R3/R4/R7 pass. |
| ACT-P3-02 | Activity routes + follow-up queue query (overdue / due today / this week). | ACT-AC1, ACT-AC2 pass in integration tests. |
| ACT-P3-03 | Web: activity timeline on lead/opportunity details, follow-up list (overdue / today / upcoming), create/complete/cancel flows (§7). | Timeline and follow-up list work against the real API; completing a TASK in place does not navigate away or change parent status. |

**Gate ACT-G3:** ACT-AC1, ACT-AC2 green; every lead/opportunity shows its activity timeline; no activity changes parent status (ACT-R3) in tests.

### P4 — Dependency: conversion and Sales integration (gate ACT-G4 → G4)

Activity has **no build tasks** in P4. It depends on the conversion split only as
a regression surface: conversion and win MUST NOT be driven by activities.

| ID | Task | Done when |
|---|---|---|
| ACT-P4-01 | Regression: conversion and win flows still create no activity-driven status change; completing a TASK on a converted/won parent leaves the parent unchanged. | Regression tests pass; no activity code written in P4. |

**Gate ACT-G4:** R12 regression green.

### P5 — Reporting, hardening and acceptance (gate ACT-G5 → G5)

| ID | Task | Done when |
|---|---|---|
| ACT-P5-01 | Reporting (§10) + audit-trail visibility for complete/cancel. | ACT-AC5 verified end to end. |
| ACT-P5-02 | Disable/suspend behaviour (§3.4), full acceptance run ACT-AC1..ACT-AC5. | ACT-AC3, ACT-AC4 green; `TEST-PLAN.md` complete. |
| ACT-P5-03 | Full verify: lint, typecheck, unit, integration and e2e tests pass. | All green with evidence in `PROGRESS.md`. |
| ACT-P5-04 | Registry + docs + release notes: update registry docs, close this split's `PROGRESS.md`, CHANGELOG entry, PR to `dev` (no self-merge, never to `main`). | PR open with gate evidence linked. |

**Gate ACT-G5:** ACT-AC1..ACT-AC5 green; lint, typecheck, unit, integration and e2e tests pass. The activity slice is ready for review — **not** for self-merge.

## 13. Repository checks before implementation

P0 MUST confirm each of these against the repository as it is on `dev` — this
spec does not assert them, it lists them as checks (canonical §13 items that
touch activities; the rest live in [`../README.md`](../README.md)):

1. The `crm` product module is absent from `packages/contracts/src/modules/product-modules.ts` on `dev`. Confirm the registration path before writing any registry code.
2. The permission-enum mechanism: whether `permission_resource` / `permission_action` are pgEnums (migration needed for the new `crm_activity` resource **and** the new `complete` action) or plain text synced by a seed (Party SPEC A2).
3. The route prefix and organization segment convention (§6.1, ⚠ verify).
4. The module-gate mechanism (`requireModule`) and how a not-yet-registered product module is handled — confirm activity routes cannot be mounted before registration.
5. The audit / activity-log mechanism: how entries are written, what metadata is allowed, and whether completion/cancellation should use it or a CRM-owned audit table (ACT-R6).
6. The `Result` / `fail` / `handleResult` pattern, closure-based module factories, `.js` import extensions, and the no-`any` rule in the server package.
7. The web conventions: `features/<resource>-module` layout, `@/features/party-module/options` precedent, `useLeadOptions` / `useOpportunityOptions` availability for parent pickers, and the i18next locale setup for a new `crm` namespace.
8. The platform jobs contract (**A6**): how a scheduled job reads the follow-up queue and notifies assignees, and what CRM must (and must not) implement for reminders (§3.6).
9. Whether a `validate:modules` task and import-boundary lint already exist in CI, and what they currently check.
10. The `MODULAR-MULTI-INDUSTRY-PLATFORM.md` spec (PR #226) is **Proposed, not merged** — re-check its status at P0 and record any conflict with this spec.

## 14. Decisions to preserve

### 14.1 Open global decisions affecting this split — all OPEN, do not implement past them

| ID | Decision | Status | Safe v1 interim (does not pre-empt the decision) |
|---|---|---|---|
| D-CRM-3 | Follow-ups: `crm_activities` of type `TASK`, or a separate task / follow-up module? | **OPEN** (choice recorded) | Follow-ups are `TASK` activities (§3.5). Confirm at ACT-G0 that no separate task module is required for v1. |
| D-CRM-6 | Ownership: single owner per record, or team / round-robin assignment? | **OPEN** | Single `assignee_id` per activity (ACT-R8); default assignee is the parent record's owner. Team assignment is out of v1. |
| D-CRM-9 | Contact persons, tags, and segmentation: in CRM, or deferred to Party? | **APPROVED 2026-12-02** (Khaled 00:31: contact-person management deferred to Party, no CRM contact directory; tags and segments were covered earlier by the 2026-12-01 19:51 summary) | Deferred to Party. No tags, contact-person, or segmentation fields on activities in v1. |

All other global decisions (D-CRM-1, D-CRM-2, D-CRM-4, D-CRM-5, D-CRM-7, D-CRM-8,
D-CRM-10, D-CRM-11) are recorded in [`../README.md`](../README.md) and in the
canonical spec §14; they do not change activity behaviour and are not repeated here.

### 14.2 Split decisions (activity-specific) — all Proposed, confirm at ACT-G0

| ID | Decision | Status | Proposal in this split |
|---|---|---|---|
| ACT-D1 | Activity status: derived from `completed_at` / `cancelled_at`, or a stored status column? | **OPEN** | Derived (§3.1); no stored status column. Non-TASK activities are created `COMPLETED` (§3.3); a future interaction is a TASK. Adds `cancelled_at`, `assignee_id`, `outcome`, `follow_up_activity_id` columns beyond the canonical §5.1 list (§5.1). |
| ACT-D2 | Activity endpoints: canonical 3 (list / create / complete) or the standard resource set? | **OPEN** | Standard set: list, options, create, get, PATCH, soft-delete, complete, cancel (§6.4). |
| ACT-D3 | Complete/cancel permission: dedicated `complete:crm_activity`, or canonical `update:crm_activity`? | **OPEN** | Dedicated `complete:crm_activity` (§8); fallback to `update:crm_activity` if rejected — no endpoint shape change. |
| ACT-D4 | Follow-up on complete: MAY `complete` create the next TASK in the same call? | **OPEN** | Yes, optional `follow_up` payload on `complete` (§6.3); exactly one follow-up, same transaction, `follow_up_activity_id` set. If rejected, follow-ups are created only via `POST /activities`. |

### 14.3 Decisions already made by the canonical spec (preserve them)

- Follow-ups are `TASK` activities; there is no separate follow-up table (D-CRM-3 interim, §3.5).
- Completing a TASK does not change parent status/stage (ACT-R3 → R12).
- Activity status changes only through lifecycle endpoints, never by generic `PATCH` (ACT-R4 → R10).
- Disable never means delete (ACT-R5 → R14).
- CRM never queries Party tables directly (INV-CRM-2); activities have no Party link at all.
- `crm` is a proposed product module, not yet in the on-dev catalog; registration is P0 work (INV-CRM-1).

---

*End of Activity split specification — v0.1 (Proposed split draft), Avuny-Bot-005, 2026-11-29. Local draft only: no GitHub branch, file, or PR was created.*
