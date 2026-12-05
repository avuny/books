# Email — Phase-2 sending infrastructure — Implementation Specification

Status: **v0.1 (Proposed)** — spec + decision record. Decisions
D-EMAIL-1…10 are **APPROVED** (owner, 2026-12-05, §14.1). No code is
authorised by this file beyond the implementation plan in
`IMPLEMENTATION-PLAN.md`; implementation phases start after this spec
merges, in plan order.

Owner: Avuny-Bot-005. Direction: owner instruction 2026-12-05 11:32 EET
("build phase- email then build support Ticketing"), recorded on Fleet
Sync #479 comment 7435741774. This is the phase-2 prerequisite named in
the Campaign specification (`../crm/campaign/SPEC.md` §6.6): platform
email infrastructure — a send API, delivery and bounce webhooks, and a
suppression list keyed by address, owned by the platform — with the CRM
campaign module as its first consumer. Support ticketing (D-CRM-11b)
follows this work; it is not specified here.

## 0. Reading order for agents

1. This file (SPEC.md) — what phase-2 email is, its boundaries, rules,
   schema, API, and the decisions that gate it (§14).
2. `IMPLEMENTATION-PLAN.md` — phases EMAIL-P0…P5, one small PR per phase.
3. `PROGRESS.md` — live tracker; tick nothing without evidence.
4. `TEST-PLAN.md` — acceptance criteria mapped to named tests.
5. `../crm/campaign/SPEC.md` §1.2, §6.6, §11.1 — the v1 non-goals this
   spec lifts, the phase-2 prerequisite statement, and the deferred
   criteria P2-AC1–P2-AC3 that become testable here.
6. `../crm/KICKOFF.md` — the D-CRM decisions that bind the first
   consumer (notably D-CRM-9 closed 2026-12-02 and D-CRM-11a/11b).

## 1. Goals and non-goals

### 1.1 Purpose

Give the platform one owned, auditable path for **marketing email**:
an organization composes a message on a CRM campaign, sends it to the
campaign's static recipient list, and the platform delivers it through a
provider — refusing suppressed or non-consenting addresses, recording
exactly who was sent to, and tracking delivery, bounce, complaint and
unsubscribe events per send and per campaign.

Transactional email already exists and is **not** rebuilt here:

- Tenant server: `apps/server/src/api/modules/messaging/` sends OTP
  codes, security notices and organization invitations through a
  `MessageSender` strategy set (console in dev, Resend in production,
  capture in tests).
- Platform server: `apps/platform-server/src/api/modules/platform-notification/`
  sends admin-templated notices (trial ending, subscription renewal,
  payment failed) through a pluggable `NotificationSender` (Q24) with a
  Resend adapter and a `notification_log`.

Phase 2 adds the marketing stream beside those, sharing the provider
adapter pattern but **not** the sending identity, the suppression rules,
or the failure modes (§2.2, EMAIL-R1).

### 1.2 Non-goals (phase-2 v1) — explicit

- **Sequences / drip automation.** One send action sends one message.
  Automated multi-step sequences need their own decision and spec
  revision; nothing here may be cited to build them.
- **Segmentation.** Audiences stay static campaign recipient lists
  (D-CRM-9 closed; campaign SPEC CAM-R3). No segment table, no audience
  rule, no re-resolution at send time beyond the enrolled list.
- **A drag-and-drop email builder.** Content is subject + body text +
  optional sanitized HTML with a small merge-field set (§6.4).
- **SMS / WhatsApp / push marketing.** The `messaging` module's phone
  channel is transactional only; marketing on other channels is a
  separate future decision.
- **Per-organization custom sending domains in v1** (D-EMAIL-2,
  settled): v1 sends from the platform marketing subdomain with the
  organization's display name and reply-to. Verified custom domains are
  a later phase.
- **Inbound email / replies handling.** Replies go to the organization's
  reply-to address, outside the platform. No inbox, no reply parsing.
- **Support ticketing.** D-CRM-11b is approved as planned only and is
  the next queue item after email; it is not specified here.
- **Replacing the transactional senders.** OTP, invitation, security
  notice and platform-notification paths keep working exactly as they
  do today; this spec must not regress them (EMAIL-R1).

## 2. Domain model and boundaries

### 2.1 Entities

| Entity | Owns | Description |
|---|---|---|
| **Email send (batch)** | Email | One send action: the message content snapshot, the source that requested it (first consumer: a CRM campaign), counts, and lifecycle status. The aggregate a worker drains. |
| **Send recipient** | Email | One addressee of one send, resolved and snapshotted at send time (address, display name, originating lead/party soft reference), with its delivery state. Send history is never rewritten by later list changes (P2-AC2). |
| **Suppression entry** | Email (platform) | An address that must not receive marketing mail: per-organization (unsubscribe, manual) or platform-global (hard bounce, spam complaint). Keyed by normalized address (campaign SPEC §6.6). |
| **Consent record** | Email (platform) | Whether an address may receive marketing mail from one organization, with source and timestamps. Keyed by (organization, normalized address). |
| **Delivery event** | Email | One provider webhook event (delivered, bounced, complained, opened, clicked, unsubscribed), ingested idempotently and applied to the send recipient it names. |
| **Organization email settings** | Email | Per-organization sending identity for marketing mail: from display name, reply-to address, postal/footer line. |

No other email entity exists in v1. In particular there is no template
library for marketing content (content lives on the send batch), no
segment, and no sequence.

### 2.2 What email owns and must not touch

Email owns its send, recipient, suppression, consent, event and settings
rows, and the provider adapter. It **must not**:

- **Send transactional mail.** OTP, invitations, security notices and
  platform notifications keep their existing paths and identities.
  Marketing suppression MUST NOT block a transactional message, and a
  transactional failure MUST NOT silently suppress marketing mail
  (EMAIL-R1; bounce feedback settled in D-EMAIL-4).
- **Query Party tables directly.** A party recipient's address is
  resolved through the Party service (canonical CRM spec INV-CRM-2;
  D-CRM-9: Party owns contact-person master data). Email stores the
  party id as a plain `uuid` soft reference, exactly as campaign
  recipients do.
- **Create a parallel contacts table.** Consent and suppression rows are
  keyed by address because the law and the provider think in addresses;
  they are not a contact directory, carry no profile data, and MUST NOT
  be synced into one (cf. campaign SPEC §2.2).
- **Auto-match addresses to Parties or Leads.** An address that appears
  in a send is never linked to a Party by matching (Party SPEC §2.2).
- **Write to Sales, Inventory, Purchasing or Accounting tables**, post
  journals, or change an organization's entitlement or module state.
  Quota consumption goes through the shared quota service only (§6.5).
- **Send on behalf of a disabled module.** The consumer's module gate
  runs before any send is accepted (EMAIL-R9).

### 2.3 Relationships

- One send → one or more send recipients. A send with zero deliverable
  recipients is refused, not created empty (EMAIL-R6).
- One send recipient → exactly one snapshotted address; the originating
  campaign recipient (lead XOR party) is recorded as soft references
  for reporting, never as a live join that can rewrite history.
- One campaign → zero or more sends. Sending does not change campaign
  status; a campaign may be sent more than once (each send is its own
  batch with its own snapshot).
- One suppression entry → one normalized address, scoped to one
  organization or platform-global. Global entries apply to every
  organization; organization entries apply only to that organization
  (scope split is D-EMAIL-6).
- One consent record → one (organization, normalized address) pair.
- One delivery event → zero or one send recipient (an event that names
  no known recipient is stored unmapped for audit, never dropped
  silently and never applied to a guessed recipient).

### 2.4 Invariants

- Every tenant email row carries a non-null `organization_id`, and every
  query is scoped by it. The only rows without an organization are
  platform-global suppression entries and unmapped delivery events.
- An address is normalized once, at write time (trim; lowercase), and
  every lookup — suppression, consent, dedupe — uses the normalized
  form. The display form is kept only on the send-recipient snapshot.
- Send history is append-only: recipient snapshots, delivery states and
  events are never rewritten by later campaign, lead or party changes
  (P2-AC2). Corrections happen by new events, not edits.
- Disabling the consumer module never deletes email data (cf.
  INV-CRM-7): sends, suppressions, consents and events are retained;
  queued batches are cancelled, not sent (EMAIL-R9).
- Money does not appear in this module. Campaign cost stays on the
  campaign (bigint minor units + `currency_code`, CAM-R8); email
  reports counts and rates, never money.

## 3. Lifecycle and status model

### 3.1 Send batch status

`QUEUED → SENDING → SENT`, with `FAILED` and `CANCELLED` as terminal
alternatives. Status changes only through lifecycle methods, never by
generic `PATCH` (cf. CAM-R5).

- `QUEUED`: accepted, recipients resolved and snapshotted, quota
  consumed, waiting for the worker.
- `SENDING`: the worker is dispatching recipients.
- `SENT`: every recipient reached a terminal dispatch state (sent,
  suppressed, skipped or failed). Delivery outcomes continue to arrive
  by webhook after `SENT`; they update recipients, not the batch.
- `FAILED`: the batch could not be dispatched at all (provider not
  configured, provider rejecting the whole batch). Per-recipient
  provider failures do not fail the batch.
- `CANCELLED`: cancelled before dispatch completed (module disabled,
  organization suspended, manual cancel while `QUEUED`). Recipients not
  yet dispatched are marked `SKIPPED` with reason `BATCH_CANCELLED`.

### 3.2 Send recipient delivery state

`QUEUED → SENT → DELIVERED`, with terminal alternatives `SUPPRESSED`,
`SKIPPED`, `FAILED`, and post-delivery marks `BOUNCED`, `COMPLAINED`,
`UNSUBSCRIBED` recorded with timestamps alongside the state.

- `SUPPRESSED`: refused at enqueue or dispatch because the address is
  on the suppression list or has no granted consent (P2-AC1). The
  reason is recorded; no provider call is made.
- `SKIPPED`: not attempted — `NO_ADDRESS` (recipient has no email),
  `DUPLICATE` (same normalized address already in the batch),
  `BATCH_CANCELLED`.
- `FAILED`: the provider rejected this recipient after retries.
- `BOUNCED`: provider reported a bounce. Hard bounce also writes a
  platform-global suppression entry; soft bounce does not (EMAIL-R4).
- `COMPLAINED`: provider reported a spam complaint; writes a
  platform-global suppression entry (EMAIL-R4).
- `UNSUBSCRIBED`: the addressee unsubscribed from this send's
  organization; writes a per-organization suppression entry and
  withdraws consent (EMAIL-R5).
- Open/click timestamps are not recorded in v1 (tracking deferred,
  D-EMAIL-8 settled); the columns exist so enabling tracking later is
  not a schema change. They never change the delivery state.

### 3.3 Consent status

`GRANTED` / `WITHDRAWN`, one row per (organization, address), with
source and timestamps for each transition. Withdrawing consent and
unsubscribing are the same act seen from two sides: either one writes
both the consent withdrawal and the per-organization suppression entry,
in one transaction (EMAIL-R5).

## 4. Business rules

- **EMAIL-R1 (stream split).** Marketing mail uses its own sending
  subdomain, provider API key and from-identity, separate from every
  transactional path. Marketing suppression never blocks transactional
  mail. (Separate subdomain: owner guidance recorded in campaign SPEC
  §6.6. The transactional-bounce feedback question is D-EMAIL-4.)
- **EMAIL-R2 (suppression is absolute).** An address with an applicable
  suppression entry (organization-scoped for this organization, or
  platform-global) MUST NOT be dispatched to, checked at enqueue and
  again at dispatch. The refusal is recorded on the recipient row
  (P2-AC1).
- **EMAIL-R3 (consent before marketing).** An address with no `GRANTED`
  consent record for the sending organization MUST NOT be dispatched
  to, under the same check-twice rule as EMAIL-R2. Consent is explicit,
  with source recorded; there are no grandfathered lists and no double
  opt-in in v1 (D-EMAIL-5, settled).
- **EMAIL-R4 (bounce/complaint feedback).** A hard bounce or spam
  complaint writes a platform-global suppression entry immediately, in
  the webhook transaction. A soft bounce records the event only; three
  soft bounces for the same address across sends escalate to a
  per-organization suppression (threshold is an implementation
  constant, proposed here, tunable without a spec change).
- **EMAIL-R5 (unsubscribe is one click and final).** Every marketing
  message carries a signed one-click unsubscribe (RFC 8058
  `List-Unsubscribe` + `List-Unsubscribe-Post`) and a human link.
  Acting on either withdraws consent and suppresses the address for
  that organization, effective immediately, without login. Re-granting
  requires a new explicit consent act; an unsubscribe is never undone
  by re-enrolling the addressee in a campaign.
- **EMAIL-R6 (snapshot at send time).** Recipients are resolved,
  deduplicated by normalized address, and snapshotted when the send is
  accepted. Later recipient-list, lead or party changes do not rewrite
  the batch (P2-AC2). A send resolving to zero deliverable recipients
  is refused with `EMAIL_NO_RECIPIENTS` and consumes no quota.
- **EMAIL-R7 (identity honesty).** The From header is the organization's
  display name on the platform marketing subdomain; reply-to is the
  organization's configured address. No organization may send as another
  organization, as the platform, or from an unverified domain.
- **EMAIL-R8 (quota).** Sending volume is limited by plan through the
  shared quota service (§6.5). A send that would exceed the remaining
  volume is refused whole, never partially dispatched to fit.
- **EMAIL-R9 (module gate).** A campaign send requires the `crm` module
  enabled for the organization; the gate runs before permission checks
  (cf. campaign SPEC §8) and refusal is `CRM_MODULE_DISABLED`.
  Disabling the module cancels `QUEUED` batches and retains all data.
  The email infrastructure itself is core, not a product module, so a
  future non-CRM consumer is not gated on CRM.
- **EMAIL-R10 (audit).** Every send acceptance, cancellation,
  suppression write/removal and consent transition writes one audit
  entry with actor, organization and ids/field names only — never
  message bodies or full address lists (cf. CAM-P4 audit pattern).
- **EMAIL-R11 (provider failure is explicit).** With no provider key
  configured, sends are refused with `EMAIL_NOT_CONFIGURED` — the
  platform never pretends to send (cf. `UnconfiguredSender` in
  platform-notification). Provider errors surface per recipient;
  silent drops are a defect.
- **EMAIL-R12 (webhooks are verified and idempotent).** Provider events
  are accepted only with a valid provider signature, ingested once per
  provider event id, and applied in occurred-at order per recipient.
  An unverifiable or replayed event changes nothing.

## 5. Database design

Table prefix `email_`, following the module-prefix convention
(`crm_campaigns`, `notification_log`). Every tenant table carries
`organization_id uuid NOT NULL`, indexed first in tenant indexes.
Migration number: next free at merge time (D-9); note that
`drizzle-kit generate` is currently broken on dev (Fleet Sync #479
comment 7435583660), so EMAIL-P1 either waits for that fix or
hand-writes the migration following the #780 precedent — recorded in
the plan, not decided here.

### 5.1 `email_sends`

| Column | Type | Notes |
|---|---|---|
| `id` | `uuid` PK, default `gen_random_uuid()` | |
| `organization_id` | `uuid` NOT NULL | Tenant scope |
| `source_module` | `text` NOT NULL | First consumer: `crm_campaign`; future consumers add values, never reuse |
| `source_id` | `uuid` NOT NULL | Soft reference (campaign id); no FK into consumer tables |
| `subject` | `text` NOT NULL | Content snapshot |
| `body_text` | `text` NOT NULL | Content snapshot |
| `body_html` | `text` NULL | Sanitized at acceptance; NULL = text-only send |
| `from_name` | `text` NOT NULL | Snapshot of org display name at send time |
| `reply_to` | `text` NULL | Snapshot; NULL = platform no-reply on the marketing subdomain |
| `status` | `text` NOT NULL | `QUEUED` / `SENDING` / `SENT` / `FAILED` / `CANCELLED` (CHECK) |
| `recipient_count` | `integer` NOT NULL | Resolved recipients in the batch |
| `deliverable_count` | `integer` NOT NULL | Recipients passing consent + suppression at enqueue; the quota-consumed count |
| `created_by` | `uuid` NULL | Actor; NULL only for system sends (none in v1) |
| `queued_at` / `sent_at` / `cancelled_at` | `timestamptz` NULL | Lifecycle stamps |
| `created_at` / `updated_at` | `timestamptz` NOT NULL | |

Indexes: `(organization_id, source_module, source_id, created_at)`,
`(status, queued_at)` for the worker claim query.

### 5.2 `email_send_recipients`

| Column | Type | Notes |
|---|---|---|
| `id` | `uuid` PK | Also the provider metadata key that maps webhooks back |
| `organization_id` | `uuid` NOT NULL | Tenant scope |
| `send_id` | `uuid` NOT NULL, FK → `email_sends.id` | |
| `address` | `text` NOT NULL | Normalized snapshot |
| `display_name` | `text` NULL | Snapshot for merge fields |
| `lead_id` / `party_id` | `uuid` NULL | Soft references; at most one set (CHECK) |
| `status` | `text` NOT NULL | §3.2 states (CHECK) |
| `skip_reason` | `text` NULL | `NO_ADDRESS` / `DUPLICATE` / `BATCH_CANCELLED` / `SUPPRESSED` / `NO_CONSENT` |
| `provider_message_id` | `text` NULL | Set on dispatch |
| `attempt_count` | `integer` NOT NULL default 0 | Dispatch retries |
| `sent_at` / `delivered_at` / `bounced_at` / `complained_at` / `unsubscribed_at` / `opened_at` / `clicked_at` | `timestamptz` NULL | Event stamps |
| `created_at` / `updated_at` | `timestamptz` NOT NULL | |

Unique: `(send_id, address)`. Indexes: `(organization_id, address)`,
`(send_id, status)`, `(provider_message_id)` where not null.

### 5.3 `email_suppressions`

| Column | Type | Notes |
|---|---|---|
| `id` | `uuid` PK | |
| `organization_id` | `uuid` NULL | NULL = platform-global entry |
| `address` | `text` NOT NULL | Normalized |
| `reason` | `text` NOT NULL | `UNSUBSCRIBE` / `HARD_BOUNCE` / `SPAM_COMPLAINT` / `MANUAL` (CHECK) |
| `source` | `text` NOT NULL | `UNSUBSCRIBE_LINK` / `PROVIDER_WEBHOOK` / `MANUAL` / `IMPORT` |
| `source_send_id` | `uuid` NULL | Soft reference to the send that produced it |
| `removed_at` / `removed_by` | `timestamptz` / `uuid` NULL | Soft removal; global bounce/complaint entries are not tenant-removable |
| `created_at` | `timestamptz` NOT NULL | |

Unique partial indexes: `(organization_id, address)` where
`organization_id IS NOT NULL AND removed_at IS NULL`; `(address)`
where `organization_id IS NULL AND removed_at IS NULL`.

### 5.4 `email_consents`

| Column | Type | Notes |
|---|---|---|
| `id` | `uuid` PK | |
| `organization_id` | `uuid` NOT NULL | |
| `address` | `text` NOT NULL | Normalized |
| `status` | `text` NOT NULL | `GRANTED` / `WITHDRAWN` (CHECK) |
| `source` | `text` NOT NULL | `LEAD_CAPTURE` / `PARTY_RECORD` / `MANUAL` / `IMPORT` / `UNSUBSCRIBE` |
| `evidence` | `text` NULL | Free-text note (where/when consent was given); never a document store |
| `granted_at` / `withdrawn_at` | `timestamptz` NULL | Latest transition stamps |
| `created_at` / `updated_at` | `timestamptz` NOT NULL | |

Unique: `(organization_id, address)`.

### 5.5 `email_delivery_events`

| Column | Type | Notes |
|---|---|---|
| `id` | `uuid` PK | |
| `organization_id` | `uuid` NULL | Resolved from the recipient; NULL when unmapped |
| `send_recipient_id` | `uuid` NULL, FK → `email_send_recipients.id` | NULL when unmapped |
| `provider` | `text` NOT NULL | e.g. `resend` |
| `provider_event_id` | `text` NOT NULL | Unique with provider — the idempotency key |
| `type` | `text` NOT NULL | `DELIVERED` / `BOUNCED` / `COMPLAINED` / `OPENED` / `CLICKED` / `UNSUBSCRIBED` |
| `occurred_at` | `timestamptz` NOT NULL | Provider timestamp |
| `payload` | `jsonb` NOT NULL | Trimmed provider payload for audit/debug |
| `created_at` | `timestamptz` NOT NULL | Ingestion time |

Unique: `(provider, provider_event_id)`. Index:
`(send_recipient_id, occurred_at)`.

### 5.6 `email_org_settings`

| Column | Type | Notes |
|---|---|---|
| `organization_id` | `uuid` PK | One row per organization, created on first save |
| `from_name` | `text` NULL | Default: organization name |
| `reply_to` | `text` NULL | Validated address; NULL = platform no-reply |
| `footer_line` | `text` NULL | Postal/contact line appended to every marketing message |
| `created_at` / `updated_at` | `timestamptz` NOT NULL | |

### 5.7 Constraints the implementation must enforce

- Suppression and consent checks use the normalized address only; a
  case-variant of a suppressed address is suppressed.
- A global suppression entry can be created only by the webhook path or
  a platform admin, never by a tenant request.
- Consent withdrawal and its suppression entry commit in one
  transaction (EMAIL-R5); neither may exist without the other for an
  unsubscribe.
- The worker claims recipients with a status transition
  (`QUEUED → SENDING` per recipient or batch claim), so two workers
  never dispatch the same recipient twice; provider calls carry the
  recipient id as metadata/idempotency key where the provider supports
  it.

## 6. Contracts and API

Contracts first (`packages/contracts/src/email/`): constants, errors,
schemas, locales en and ar — following the per-resource steps in
`../crm/KICKOFF.md` §6. Services return `Result`; errors are
`UPPER_SNAKE` codes; every tenant route is
`/organizations/{orgId}/...`.

### 6.1 Endpoints

| Endpoint | Purpose | Permission |
|---|---|---|
| `POST /organizations/{orgId}/crm/campaigns/{id}/send` | Compose + send to the campaign's recipient list (§6.3) | `send:campaign` |
| `GET /organizations/{orgId}/crm/campaigns/{id}/sends` | Send history for a campaign (paginated, with delivery counts) | `read:campaign` |
| `GET /organizations/{orgId}/crm/campaigns/{id}/sends/{sendId}` | One send: content snapshot, counts, recipient states (paginated) | `read:campaign` |
| `GET /organizations/{orgId}/email/suppressions` | List this organization's suppression entries (global entries shown read-only, marked global) | `list:email` |
| `POST /organizations/{orgId}/email/suppressions` | Manually suppress an address for this organization | `create:email` |
| `DELETE /organizations/{orgId}/email/suppressions/{id}` | Remove an organization-scoped entry (global entries refused) | `delete:email` |
| `GET /organizations/{orgId}/email/consents` | List consent records (filter by status) | `list:email` |
| `POST /organizations/{orgId}/email/consents` | Record a consent grant/withdrawal with source + evidence | `create:email` |
| `GET`/`PUT /organizations/{orgId}/email/settings` | Read/update from-name, reply-to, footer line | `read:email` / `update:email` |
| `GET /public/email/unsubscribe/{token}` | Human unsubscribe landing (en/ar, no login) | public, signed token |
| `POST /public/email/unsubscribe/{token}` | One-click unsubscribe (RFC 8058) | public, signed token |
| `POST /webhooks/email/{provider}` | Provider delivery events, signature-verified (EMAIL-R12) | provider signature |

There is no generic "send arbitrary email" endpoint. Every send names
its source module and source record; a future consumer adds its own
send endpoint over the same service, it does not reuse the campaign
one.

### 6.2 Service methods (email module)

- `enqueueSend(tx, { organizationId, sourceModule, sourceId, content, recipients, actor })`
  — resolves, dedupes, consent/suppression-checks, snapshots, consumes
  quota, inserts batch + recipients in one transaction; returns the
  send summary. The campaign route is a thin adapter over this.
- `dispatchBatch(sendId)` — worker entry: claims the batch, re-checks
  suppression/consent per recipient (EMAIL-R2/R3), renders merge
  fields + unsubscribe links, calls the provider adapter, records
  provider message ids and per-recipient outcomes.
- `applyDeliveryEvent(event)` — webhook ingestion: verify, dedupe by
  provider event id, update recipient, write suppression/consent side
  effects (EMAIL-R4/R5) in one transaction.
- `suppressAddress` / `removeSuppression` / `recordConsent` /
  `withdrawConsent` — the only writers of suppression/consent rows.
- `isDeliverable(organizationId, address)` — the single
  consent+suppression predicate used at enqueue and dispatch.

### 6.3 Campaign send flow

1. Gate: `crm` module enabled (EMAIL-R9), then `send:campaign`.
2. Campaign must be `ACTIVE` (sending from `DRAFT`/`COMPLETED`/
   `CANCELLED` is refused `EMAIL_CAMPAIGN_NOT_SENDABLE`). Sending does
   not change campaign status.
3. Resolve each enrolled recipient to an address: lead recipient →
   Lead contact snapshot email; party recipient → Party service
   contact email. No address → `SKIPPED/NO_ADDRESS`. No auto-matching,
   ever.
4. Dedupe by normalized address (`DUPLICATE`), consent-check
   (`SUPPRESSED/NO_CONSENT`), suppression-check (`SUPPRESSED`).
5. Zero deliverable → refuse `EMAIL_NO_RECIPIENTS`, no quota consumed.
   Otherwise consume volume quota for the deliverable count (§6.5);
   insufficient quota refuses the whole send (EMAIL-R8).
6. Snapshot content + identity, insert batch + recipients, return
   counts (deliverable / suppressed / skipped) so the UI can show
   exactly what will happen before the worker runs.

A **test send** (`test_send_to` in the request body) delivers one copy
to a single address the sender types, bypassing recipient resolution,
consent and quota, clearly marked as a test in the subject. It creates
no batch row. Test sends ship in v1 (D-EMAIL-9, settled).

### 6.4 Content and merge fields

Subject (required, length-capped), `body_text` (required),
`body_html` (optional, sanitized server-side against an allowlist; no
scripts, no forms, no external tracking pixels of the organization's
own). Merge fields: `{{first_name}}`, `{{company}}`, and the
system-injected `{{unsubscribe_url}}` — mandatory in HTML, appended
automatically to text. Unknown merge fields are refused at acceptance
(`EMAIL_INVALID_CONTENT`), following the platform-notification
template-variable rule. The footer line from org settings is appended
to every message.

### 6.5 Quota

Campaign records already consume `limit.crm_campaigns_per_month`
(Free 0 / Pro 20 / Max 200 / Legacy 2000) on first save. Sending
volume is a separate limit — key
`limit.crm_campaign_emails_per_month`, consumed through the shared
quota service inside the enqueue transaction, count = deliverable
recipients. Verified at EMAIL-P0-02 (2026-12-05):
`consumeDocumentQuota` (PR #503/#553 pattern) counts one document
per call and has no count parameter; the counted primitive is
`consumeUsage(amount)` beneath it. EMAIL-P3 extends the shared
service with an optional count (recommended) rather than looping
per recipient. The quota type itself is registered in EMAIL-P1
(`crm_campaign_email`, starter limits Free 0 / Pro 20 / Max 200 /
Legacy 2000). Monthly
recipient cap per plan (D-EMAIL-7, settled): **Free 0 / Pro 20 /
Max 200 / Legacy 2000**; the per-send cap equals the monthly cap, and
there is no new-organization ramp in v1. Refusal is
`EMAIL_SEND_QUOTA_EXCEEDED` (403) and consumes nothing. Dispatch-time
suppressions are not refunded in v1.

### 6.6 Error codes (UPPER_SNAKE)

| Code | HTTP | Meaning |
|---|---|---|
| `EMAIL_NOT_CONFIGURED` | 503 | No provider key for the marketing stream (EMAIL-R11) |
| `EMAIL_CAMPAIGN_NOT_SENDABLE` | 409 | Campaign not `ACTIVE` |
| `EMAIL_NO_RECIPIENTS` | 422 | Zero deliverable recipients after resolution/checks |
| `EMAIL_SEND_QUOTA_EXCEEDED` | 403 | Volume limit would be exceeded (EMAIL-R8) |
| `EMAIL_INVALID_CONTENT` | 422 | Missing subject/body, unknown merge field, unsanitizable HTML |
| `EMAIL_INVALID_ADDRESS` | 422 | Malformed address in a manual suppression/consent/settings write |
| `EMAIL_SUPPRESSION_NOT_FOUND` | 404 | No such entry in this organization |
| `EMAIL_SUPPRESSION_GLOBAL` | 403 | Tenant tried to remove a platform-global entry |
| `EMAIL_CONSENT_NOT_FOUND` | 404 | No consent record for the address |
| `EMAIL_UNSUBSCRIBE_TOKEN_INVALID` | 400 | Bad/expired unsubscribe token |
| `CRM_MODULE_DISABLED` | 403 | Existing gate error (EMAIL-R9) |

All codes carry en/ar locale copy in contracts, per convention.

## 7. UI

Web, under the existing CRM group; English and Arabic, RTL-safe,
light/dark, desktop/mobile — inspected screenshots required before any
UI PR merges (screenshot gate, Khaled decision 2026-12-03).

- **Campaign detail → Send**: compose dialog (subject, body text,
  optional HTML, merge-field hints, test-send field), recipient summary
  before confirming (enrolled / deliverable / suppressed / no-address
  counts from a preview call or the send response), send button gated
  on `send:campaign` and campaign `ACTIVE`.
- **Campaign detail → Sends tab**: send history with per-send counts
  (sent / delivered / bounced / complained / unsubscribed / suppressed)
  and a recipient-state drill-down.
- **Campaign report** gains delivery counts beside the existing
  attribution/revenue report; revenue reporting is unchanged
  (reporting-only, D-CRM-10).
- **Email settings** (organization settings area): from-name, reply-to,
  footer line; suppression list view (organization entries removable,
  global entries read-only and marked); consent list view with manual
  record/withdraw.
- **Unsubscribe landing**: public page, en/ar by token locale or
  `Accept-Language`, confirms the organization name and that no further
  marketing mail will be sent; no login, no other data exposed.

No dashboard widgets are part of this spec (board #738: CRM dashboard
widgets come later under the new application model).

## 8. Permissions

| Resource | Actions | Meaning |
|---|---|---|
| `campaign` (existing) | + `send:campaign` | Sending is its own action: a role may manage campaigns without being allowed to mail the list. Default grants follow `update:campaign` holders at implementation time and MUST be proposed in EMAIL-P1 and confirmed at its gate. |
| `email` (new, core) | `list:email`, `read:email`, `create:email`, `update:email`, `delete:email` | Suppression/consent/settings management. Core (`product: "core"` in the registry, verified EMAIL-P0-02) because the infrastructure is platform-owned; the campaign send path is additionally gated on `module.crm` (EMAIL-R9). |

Registry entry for `email` with no sidebar item of its own in v1
(settings live under organization settings; campaign UI under CRM).
Role labels en/ar per KICKOFF §6. The module gate runs before any
permission check on campaign routes. Portal users are out of scope.
Platform admins see global suppressions in the platform admin area
(read-only in v1; removal is a later decision if ever needed).

## 9. Accounting and inventory effects

None. Sending creates no Sales document, no journal, no stock movement
(cf. INV-CRM-8). Provider cost is a platform operating cost; campaign
`cost_minor` remains whatever the organization records manually —
email does not write it. Quota consumption is an entitlement effect
only (§6.5).

## 10. Reporting and reconciliation

- Per-send counts derived live from `email_send_recipients` (no
  reporting table): queued, sent, delivered, bounced, complained,
  unsubscribed, suppressed, skipped, failed. Open/click counts join
  only when tracking is enabled (deferred, D-EMAIL-8 settled).
- Per-campaign rollup across its sends, shown beside the existing
  attribution report. Rates (delivery/bounce/complaint) are computed
  over dispatched recipients; denominators are stated in the UI copy so
  a rate is never shown without its base.
- Reconciliation: every dispatched recipient has either a provider
  message id or a recorded failure; every provider event is either
  applied to a recipient or stored unmapped with its payload. A daily
  platform-side check for batches stuck in `SENDING` and unmapped
  events is an operations follow-up, noted in the plan, not v1 scope.

## 11. Acceptance criteria

- **EMAIL-AC1** (= P2-AC1): A campaign cannot be sent to an unsubscribed
  or hard-bounced addressee; the recipient is recorded `SUPPRESSED`
  with reason, no provider call is made, and the suppression record
  exists on the platform list.
- **EMAIL-AC2** (= P2-AC2): Sending records exactly the addressees
  resolved at send time; later recipient-list, lead or party changes do
  not rewrite send history.
- **EMAIL-AC3** (= P2-AC3): Delivery, bounce, complaint and unsubscribe
  events are tracked per send and reported per campaign. (Open/click
  tracking is deferred, D-EMAIL-8 settled; the event table already
  accommodates it.)
- **EMAIL-AC4**: An address with no granted consent for the
  organization is refused at enqueue and at dispatch, recorded
  `SUPPRESSED/NO_CONSENT`.
- **EMAIL-AC5**: One-click unsubscribe (header POST and human link)
  withdraws consent and suppresses the address for that organization
  immediately; the next send to that address is refused; other
  organizations' sends to the same address are unaffected
  (D-EMAIL-6, settled).
- **EMAIL-AC6**: A hard bounce or spam complaint webhook writes a
  platform-global suppression; a later send from a *different*
  organization to that address is refused (D-EMAIL-6, settled).
- **EMAIL-AC7**: Volume quota: a send exceeding the remaining monthly
  volume is refused whole with `EMAIL_SEND_QUOTA_EXCEEDED`, consumes
  nothing, and creates no batch; a send within quota consumes exactly
  the deliverable count.
- **EMAIL-AC8**: Module gate and permissions: with CRM disabled, send
  is refused `CRM_MODULE_DISABLED` and queued batches are cancelled
  with data retained; without `send:campaign`, send is refused while
  campaign reads still work; tenant isolation holds on every email
  table and endpoint.
- **EMAIL-AC9**: Transactional isolation: with marketing suppression
  entries present for an address, OTP/invitation/platform-notification
  sends to that address still work; marketing sends use the marketing
  subdomain identity, never the transactional one.
- **EMAIL-AC10**: Webhook safety: unsigned, badly-signed and replayed
  provider events change nothing; a valid event applies once.
- **EMAIL-AC11**: en/ar parity for all new copy and error codes;
  unsubscribe landing renders correctly in both locales, RTL-safe;
  UI screenshots inspected (en/ar, light/dark, desktop/mobile).

## 12. Implementation tasks

Phased in `IMPLEMENTATION-PLAN.md`: EMAIL-P0 decisions (answered
2026-12-05, §14.1) + repository verification → P1
contracts/schema/registry/provider adapter → P2 suppression, consent,
unsubscribe, webhooks → P3 send pipeline + campaign send endpoint +
quota → P4 web UI → P5 hardening and acceptance. One small PR per
phase; P3 may split (queue/worker, then endpoint) if review size
demands it.

## 13. Repository checks before implementation

Done at EMAIL-P0-02 (2026-12-05, against dev `c76e0bb4`); full
evidence in `PROGRESS.md` "Discovery findings". Summary:

- Provider adapter seam confirmed: tenant `messaging` strategies
  (`MessageSender`, OTP-shaped) and platform `NotificationSender`
  (text-only, `UnconfiguredSender` refusal precedent). Phase-2 adds
  a marketing `EmailProvider` adapter beside them with new env names
  (proposed `RESEND_MARKETING_API_KEY`, `EMAIL_MARKETING_FROM`,
  `RESEND_WEBHOOK_SECRET`); transactional paths are not refactored.
- Queue pattern confirmed (`data-exchange` queue-driver /
  queue-worker). Worker bindings today cover data-exchange only:
  EMAIL-P3 adds a queue + DLQ + bindings and multiplexes the Worker
  `queue` export (recommended), or dispatches by cron claim.
  Deploy-surface change; Bot-001 awareness at EMAIL-P3.
- Party service contract confirmed: `PartyDto.emails[]` with exactly
  one primary; `PartyService.get` returns it (permission- and
  suite-gated, so enqueue resolution may still yield `NO_ADDRESS`).
  EMAIL-P3 extends campaign's `PartyPort` with a primary-email
  lookup. Lead snapshot email is nullable.
- Quota counted consumption does **not** exist on
  `consumeDocumentQuota` (one document = +1); `consumeUsage(amount)`
  beneath it does. EMAIL-P3 extends the shared service; EMAIL-P1
  registers the `crm_campaign_email` quota type (§6.5).
- Migration generation is broken on dev (snapshots missing for
  0082–0084, 0086, 0087, 0089, 0090; #479 comment 7435583660).
  Journal top is `0090_business_applications` (landed with #783);
  next free is 0091, re-checked at merge (D-9), never reused.
  EMAIL-P1 hand-writes its migration per the #780 precedent.
- Resend webhook scheme confirmed (Svix headers, `whsec_` secret,
  SDK `webhooks.verify`, dedupe on `svix-id`, bounce hard/soft via
  `data.bounce.type`); nothing exists in repo yet. The receiver is
  the tenant server's first public webhook route, mirroring the
  platform payment-webhook shape. Needed before EMAIL-P2.

## 14. Decisions

### 14.1 Settled decisions — APPROVED 2026-12-05

All ten decisions are **APPROVED as recommended**: owner decision,
Khaled, WhatsApp 2026-12-05 11:47 EET, "Approve all", answering the
ten items posted on Fleet Sync #479 (comment 7435774929), relayed by
Main, `wamid.HBgMMjAxMTI4NjYzNjYzFQIAEhggQUNCM0QzOTQwNTJDRjNGREM1REE3QjA4NzFFMzBBOUMA`.
Recorded on PR #781 comment 7435934342 and in the #479 Decisions log.
Scope: the email decisions only.

| ID | Settled decision |
|---|---|
| D-EMAIL-1 | Provider is **Resend**, with a separate API key and a separate marketing subdomain, so OTP and invoice mail keep their own reputation and rate limits. |
| D-EMAIL-2 | v1 sends from the **platform marketing subdomain**. Per-organization verified custom domains come later. The DNS records (SPF, DKIM, DMARC) are an **owner action** — v1 cannot go live until they exist. |
| D-EMAIL-3 | From-identity is the **organization's display name** on the platform subdomain with the organization's **reply-to**; the footer line comes from organization settings. |
| D-EMAIL-4 | Marketing bounces and complaints suppress **marketing only**. Transactional mail is never blocked by marketing suppression, and transactional bounces do not auto-suppress marketing in v1. |
| D-EMAIL-5 | An **explicit consent record is required** before the first marketing send, with the source recorded. No double opt-in in v1. **No grandfathered lists** unless the owner says so separately — imported parties cannot be mailed until consent exists for them. |
| D-EMAIL-6 | Unsubscribe is **per organization**. Hard bounce and spam complaint suppression are **platform-global**, because the subdomain is shared. |
| D-EMAIL-7 | Monthly recipient cap per plan: **Free 0, Pro 20, Max 200, Legacy 2000** (`limit.crm_campaign_emails_per_month`). Per-send cap equals the monthly cap. No new-organization ramp in v1. |
| D-EMAIL-8 | **Delivery, bounce, complaint and unsubscribe tracking in v1.** Open and click tracking deferred; the event table already accommodates them. |
| D-EMAIL-9 | Content model is **subject, text, optional sanitized HTML with merge fields, plus test send**. No builder, no template library in v1. |
| D-EMAIL-10 | **Send-now only in v1.** Scheduling and sequences stay out. |

### 14.2 Decisions already made (preserve them)

- Marketing mail is sent from a **separate subdomain** so spam
  complaints cannot hurt password-reset and invoice mail (owner
  guidance recorded in campaign SPEC §6.6; platform subdomain in v1,
  DNS records are an owner action — D-EMAIL-2, settled §14.1).
- Consent, bounces and unsubscribes are handled by the **platform
  email infrastructure**, suppression list keyed by address, owned
  there — not in the campaign module (campaign SPEC §1.2, §6.6).
- Campaigns narrow, attribution + reporting only in v1; sending is
  phase 2 (D-CRM-11a, APPROVED 2026-12-01). Support ticketing planned
  only, next after email (D-CRM-11b, approved as planned).
- Party owns contact-person master data; no CRM contact directory, no
  tags/segmentation, no automatic matching (D-CRM-9, CLOSED
  2026-12-02). Party is the only integration boundary.
- Attribution is first-touch and immutable (CAM-R2); sending does not
  change attribution or campaign status.
- Campaign record quota `limit.crm_campaigns_per_month` exists (Free 0
  / Pro 20 / Max 200 / Legacy 2000, consumed on first save, PR #553).
  Sending volume is a new, separate limit with the same plan values
  (D-EMAIL-7, settled §14.1).
- Resend is integrated for transactional mail in both servers with
  pluggable sender abstractions (code fact: `messaging` module,
  `platform-notification` Q24); marketing also uses Resend, on a
  separate key + subdomain (D-EMAIL-1, settled §14.1).
- PRs to `dev` only, Bot-001 merges on substantive review + fresh
  green CI, no main release or prod writes without Khaled's explicit
  OK, migration numbers next-free at merge time (KICKOFF rules, D-9).

---

*End of Email phase-2 specification — v0.1 (Proposed), Avuny-Bot-005,
2026-12-05. Written under owner direction of 2026-12-05 11:32 EET
(#479 comment 7435741774); decisions D-EMAIL-1…10 approved 2026-12-05
11:47 EET (§14.1). No code is authorised by this file beyond the
implementation plan in IMPLEMENTATION-PLAN.md.*
