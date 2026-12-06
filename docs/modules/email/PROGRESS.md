# PROGRESS — Email (phase-2 sending infrastructure)

## How to use this file

Live tracker for `SPEC.md` + `IMPLEMENTATION-PLAN.md`. Tick nothing
without evidence (PR link, head SHA, CI result, screenshot). Update in
the same commit as the work. Owner decisions are recorded in the
decision log with date + source; a recommendation is not a decision.

## Next action

Decisions are answered and EMAIL-P0-02 repository verification is
done (2026-12-05, below; spec PR #781 merged, merge commit
`fcbafcee`). Next: EMAIL-P1, which waits on the user's post-warning
local-clone go-ahead. Go-live additionally waits on the owner DNS
records (D-EMAIL-2). P1 execution detail (per-task plan,
dependency map, migration-risk note, test matrix) is prepared in
IMPLEMENTATION-PLAN §5A under the 2026-12-06 owner checkpoint;
implementation remains held. Support ticketing (D-CRM-11b) is
next after email; do not start it in parallel.

## Status board

| Phase | Scope | Tasks | Gate | State |
|---|---|---|---|---|
| EMAIL-P0 | Decisions + repository verification | 2 / 2 | EMAIL-G0 | decisions approved + verification done 2026-12-05 |
| EMAIL-P1 | Contracts, database, registry, provider adapter | 0 / 4 | EMAIL-G1 | not started |
| EMAIL-P2 | Suppression, consent, unsubscribe, webhooks | 0 / 3 | EMAIL-G2 | not started |
| EMAIL-P3 | Send pipeline + campaign send endpoint | 0 / 3 | EMAIL-G3 | not started |
| EMAIL-P4 | Web UI | 0 / 4 | EMAIL-G4 | not started |
| EMAIL-P5 | Hardening and acceptance | 0 / 2 | EMAIL-G5 | not started |

Total: 2 / 18 tasks. Direction recorded 2026-12-05 (#479 comment
7435741774); CRM quality pass (#738) paused by the same direction.

## Tasks

### EMAIL-P0 — Decisions and verification · PLAN §4

- [x] EMAIL-P0-01 Owner answers to D-EMAIL-1…10 recorded below.
  Asked on #479 comment 7435774929; approved 2026-12-05 11:47 EET
  (PR #781 comment 7435934342, wamid in decision log). Gate EMAIL-G0
  (decisions) passed.
- [x] EMAIL-P0-02 Repository verification (SPEC §13) done 2026-12-05
  against dev `c76e0bb4` (read-only, via GitHub API; no clone
  execution). Findings in "Discovery findings" below; spec/plan
  corrections in the same docs PR. Gate EMAIL-G0 fully passed.

### EMAIL-P1 — Contracts, database, registry, provider adapter · PLAN §5

- [ ] EMAIL-P1-01 Contracts `packages/contracts/src/email/` (constants,
  errors, schemas, locales en/ar parity).
- [ ] EMAIL-P1-02 Schema + migration (`email_sends`,
  `email_send_recipients`, `email_suppressions`, `email_consents`,
  `email_delivery_events`, `email_org_settings`); clean on fresh DB
  and on dev. Migration number next-free at merge (D-9).
- [ ] EMAIL-P1-03 Registry: `email` core resource, `send` action on
  `campaign`, role labels en/ar, default grants proposed + confirmed.
- [ ] EMAIL-P1-04 Provider adapter (marketing stream) + capture +
  unconfigured adapters; unit tests; no live provider calls in CI.

### EMAIL-P2 — Suppression, consent, unsubscribe, webhooks · PLAN §6

- [ ] EMAIL-P2-01 Suppression/consent services + tenant routes +
  settings routes; audit entries.
- [ ] EMAIL-P2-02 Unsubscribe: signed token, public landing en/ar,
  RFC 8058 one-click; withdrawal + suppression in one transaction.
- [ ] EMAIL-P2-03 Provider webhook receiver: signature verify,
  idempotent ingestion, bounce/complaint suppression side effects.

### EMAIL-P3 — Send pipeline and campaign send endpoint · PLAN §7

- [ ] EMAIL-P3-01 Enqueue service: resolution, dedupe, checks,
  snapshot, quota consumption — one transaction.
- [ ] EMAIL-P3-02 Dispatch worker: claim, re-check, render, provider
  dispatch, retries, module-disable cancellation, rate limiting.
- [ ] EMAIL-P3-03 Campaign send/history routes; gate + `send:campaign`.

### EMAIL-P4 — Web UI · PLAN §8

- [ ] EMAIL-P4-01 Campaign Send dialog (compose, summary, test send
  iff D-EMAIL-9 approves).
- [ ] EMAIL-P4-02 Sends tab + recipient drill-down; delivery counts on
  campaign report.
- [ ] EMAIL-P4-03 Org email settings; suppression + consent views.
- [ ] EMAIL-P4-04 Unsubscribe landing polish en/ar RTL (if P2 minimal).

### EMAIL-P5 — Hardening and acceptance · PLAN §9

- [ ] EMAIL-P5-01 Full verify (typecheck, lint, unit, int, e2e;
  permission matrix + tenant isolation incl. email routes).
- [ ] EMAIL-P5-02 Acceptance: EMAIL-AC1–AC11 named passing tests;
  campaign P2-AC1–P2-AC3 marked satisfied; operations notes recorded.

## Decision log

### Settled — APPROVED 2026-12-05 (SPEC §14.1)

Khaled, WhatsApp 2026-12-05 11:47 EET, "Approve all",
`wamid.HBgMMjAxMTI4NjYzNjYzFQIAEhggQUNCM0QzOTQwNTJDRjNGREM1REE3QjA4NzFFMzBBOUMA`,
relayed by Main; recorded on PR #781 comment 7435934342 and in the
#479 Decisions log.

| ID | Settled decision |
|---|---|
| D-EMAIL-1 | Resend, separate API key + separate marketing subdomain |
| D-EMAIL-2 | Platform marketing subdomain v1; custom domains later; DNS (SPF/DKIM/DMARC) owner action — no go-live until they exist |
| D-EMAIL-3 | Org display name on platform subdomain, org reply-to, footer from org settings |
| D-EMAIL-4 | Marketing suppression never blocks transactional; transactional bounces don't auto-suppress marketing v1 |
| D-EMAIL-5 | Explicit consent record required, source recorded; no double opt-in; no grandfathered lists |
| D-EMAIL-6 | Unsubscribe per-org; hard bounce + spam complaint platform-global |
| D-EMAIL-7 | Monthly recipient cap Free 0 / Pro 20 / Max 200 / Legacy 2000; per-send cap = monthly cap; no ramp |
| D-EMAIL-8 | Delivery/bounce/complaint/unsubscribe tracking v1; open/click deferred |
| D-EMAIL-9 | Subject + text + optional sanitized HTML + merge fields + test send; no builder/library |
| D-EMAIL-10 | Send-now only; scheduling/sequences out |

### Already decided (SPEC §14.2 — preserve)

- Separate marketing subdomain (owner guidance, campaign SPEC §6.6).
- Platform-owned, address-keyed suppression; consent/bounces/
  unsubscribes handled by platform infra, not the campaign module
  (campaign SPEC §1.2, §6.6).
- D-CRM-11a campaigns narrow APPROVED 2026-12-01; D-CRM-11b ticketing
  planned only, next after email (KICKOFF §2).
- D-CRM-9 CLOSED 2026-12-02: Party owns contact-person master data;
  no CRM contact directory, tags, segmentation, auto-matching.
- Campaign record quota `limit.crm_campaigns_per_month` exists
  (Free 0 / Pro 20 / Max 200 / Legacy 2000, PR #553).
- Direction 2026-12-05: phase-2 email, then support ticketing; CRM
  quality pass paused (#479 comment 7435741774).

## Deviations

None yet. Record any departure from SPEC/PLAN here with the reason and
who approved it.

## Verification log

- 2026-12-05: Spec set written (SPEC v0.1 Proposed + plan + progress +
  test plan) under owner direction of 2026-12-05 11:32 EET. Existing
  transactional paths verified in code: tenant `messaging` module
  (Resend strategy, capture sender) and platform
  `platform-notification` (templates en/ar, `NotificationSender`,
  Resend fetch adapter, `notification_log`). No code changed by the
  spec PR; CI evidence recorded on the PR.
- 2026-12-05 11:47 EET: D-EMAIL-1…10 approved as recommended (owner
  WhatsApp "Approve all", wamid in decision log; PR #781 comment
  7435934342; #479 Decisions log entry). SPEC §14.1 flipped to Settled
  in the same PR before merge, per that comment's request.
- 2026-12-05: EMAIL-P0-02 repository verification against dev
  `c76e0bb4` (PR #783 merge). Read-only via the GitHub API — adapter
  seams, queue pattern + Worker bindings, Party address contract,
  quota counted consumption, migration-generation state, Resend
  webhook scheme. Findings below; three spec assumptions corrected
  (quota counted consumption, registry `product: "core"` wording,
  Party contract availability).

## Discovery findings (EMAIL-P0-02, verified 2026-12-05 on dev `c76e0bb4`)

- **Adapter seams — confirmed, marketing adapter is new code beside
  them.** Tenant `messaging`
  (`apps/server/src/api/modules/messaging/`): `MessageSender`
  interface is OTP-shaped (`sendOtp` / `sendSecurityNotice` /
  `sendInvitation`); strategies `ConsoleMessageSender`,
  `ResendEmailSender` (Resend SDK `^6.34.1`, `config.RESEND_API_KEY`
  + `config.EMAIL_FROM`, sends from/to/subject/html only),
  `WhatsAppMessageSender`, picked by `ChannelMessageSender`;
  `CaptureMessageSender` is the test-only sink
  (`MESSAGE_SENDER_MODE=capture`, refused in production) — the
  capture-adapter precedent for EMAIL-P1-04. Platform
  `platform-notification` (`apps/platform-server/.../platform-notification.sender.ts`):
  `NotificationSender.send({to, subject, body})`,
  `ResendFetchSender` (raw fetch, text only), `UnconfiguredSender`
  refuses explicitly — the EMAIL-R11 precedent. Neither seam carries
  headers/tags/reply-to, so EMAIL-P1-04 adds a marketing
  `EmailProvider` interface; it does not extend `MessageSender`.
  `RESEND_API_KEY` / `EMAIL_FROM` are the transactional env names
  (also referenced in `apps/server/src/api/config.ts`, `turbo.json`,
  `.github/workflows/deploy.yml`, `scripts/check-wrangler-vars.mjs`):
  the marketing stream needs **new env names** (proposed
  `RESEND_MARKETING_API_KEY`, `EMAIL_MARKETING_FROM`,
  `RESEND_WEBHOOK_SECRET`), and adding them touches deploy config —
  owner/Bot-001 deploy surface, flag at EMAIL-P1.
- **Queue pattern + Worker bindings — pattern confirmed, bindings
  are data-exchange-only.** `data-exchange/queue-driver.ts` (pure:
  message parse, advance decision, backoff, stalled-job sweep,
  retention) + `queue-worker.ts` (`handleQueueBatch`,
  `handleScheduled`, `SWEEP_CRON` `*/15 * * * *`) is the pattern to
  mirror. Tenant Worker entry `apps/server/src/index.ts` exports
  `fetch` / `queue` / `scheduled`; `queue` is currently only the
  data-exchange consumer, `scheduled` chains inventory-costing →
  assembly-order → data-exchange. `apps/server/wrangler.jsonc` has
  exactly one queue (`data-exchange-advance` + DLQ, bindings
  `DATA_EXCHANGE_ADVANCE` / `DATA_EXCHANGE_ADVANCE_DLQ`), one R2
  bucket, crons `*/15`, `17 3`, `47 3`, `13 4`. EMAIL-P3 therefore
  needs either a new queue + DLQ + bindings in `wrangler.jsonc` and
  queue-name multiplexing in `index.ts` (recommended; mirrors
  data-exchange), or a cron-claim dispatch with no new binding.
  Deploy-surface change either way — Bot-001 awareness at EMAIL-P3,
  not an owner product decision.
- **Party address contract — available today.** `PartyDto.emails[]`
  (`{id, email, label, isPrimary}`; a non-empty list has exactly one
  primary — contracts `packages/contracts/src/party/schemas.ts`),
  list items carry `primaryEmail`, and
  `PartyService.get(actorId, orgId, id, "CUSTOMER")` returns the DTO.
  Campaign's `PartyPort` (`campaign/deps.ts`) currently exposes only
  `assertActiveCustomer` + `getCustomerDisplayName`; EMAIL-P3 extends
  the port with a primary-email lookup on the same best-effort
  pattern. Caveat: `get` is permission-gated (party READ) and
  suite-gated, so resolution at enqueue (SPEC §6.3) can return
  no-address for an actor without party read — record `NO_ADDRESS`,
  never fail the send. Lead side: `crm_leads.email` is nullable
  (`contact_name` is not), so lead recipients can also be
  `NO_ADDRESS`. Recipient rows (`crm_campaign_recipients`) are
  lead-XOR-party soft references with no email column, as SPEC §2.2
  assumes.
- **Quota counted consumption — spec assumption corrected.**
  `consumeDocumentQuota(tx, {orgId, quotaKey, documentId, ...})`
  (`packages/entitlements/src/document-quota.ts`) has **no count**:
  one document = +1, idempotent per `documentId` via the usage
  ledger. `limit.crm_campaign_emails_per_month` does not exist yet.
  The layer below, `consumeUsage(tx, {orgId, key, amount, limit,
  period})` (`packages/entitlements/src/usage.ts`), already supports
  `amount > 1` atomically. EMAIL-P3 must extend the shared service
  (optional `count` on `consumeDocumentQuota`, coordinated with the
  quota owner) or consume via `consumeUsage` + ledger write itself;
  extending is recommended (one idempotency story). Registering the
  quota type is EMAIL-P1 work: `q("crm", "crm_campaign_email", …,
  L(0, 20, 200))` in `DOCUMENT_QUOTA_TYPES` yields exactly
  `limit.crm_campaign_emails_per_month` with Legacy 2000
  (`L` defaults legacy to 10× Max), matching D-EMAIL-7. Starter
  limits are seeded data (`backfillStarterLimits`); a new enforced
  type needs the seed/backfill path checked at EMAIL-P1.
- **Migration generation on dev — still broken; 0090 already
  landed.** Journal `packages/db/drizzle/meta/_journal.json`: 91
  entries, idx 0–90 contiguous, top `0090_business_applications`
  (landed with PR #783, dev `c76e0bb4`) — **next free number is
  0091** (re-check at merge, D-9). PR #785, which the fleet order
  (#479 comment 7436256997) said owns 0090, is still open at
  verification time; its renumber/rebase is Bot-008's lane, noted
  here only so EMAIL-P1 does not assume 0090 is free. Snapshots in
  `packages/db/drizzle/meta/` stop at `0081`, then only `0085` and
  `0088` — missing `0082/0083/0084/0086/0087/0089/0090` — so
  `drizzle-kit generate` still cannot diff (Bot-004, #479 comment
  7435583660). EMAIL-P1 hand-writes its migration + journal entry
  per the #780 precedent and says so in the PR; it does not wait
  for the generate fix.
- **Resend webhook scheme — confirmed, nothing in repo yet.** No
  `svix` dependency, no `RESEND_WEBHOOK_SECRET`, no Resend webhook
  handler (code search 2026-12-05). Resend signs via Svix:
  `svix-id` / `svix-timestamp` / `svix-signature` headers, `whsec_`
  secret, base64 HMAC-SHA256 over `id.timestamp.raw_body`, 5-minute
  replay window; the installed Resend SDK verifies
  (`resend.webhooks.verify`), so no new dependency. Dedupe key is
  the `svix-id` delivery id (at-least-once delivery);
  `data.email_id` is the provider message id to store at dispatch,
  and send-time `tags` come back as `data.tags` — the recipient-id
  correlation mechanism for EMAIL-P3-02. Events needed in v1:
  `email.delivered`, `email.bounced` (`data.bounce.type` =
  `Permanent` → hard/global suppression, `Transient` → soft,
  `Undetermined` → record only), `email.complained`,
  `email.delivery_delayed`, `email.failed`, `email.suppressed`;
  `email.opened` / `email.clicked` deferred (D-EMAIL-8). Existing
  webhook precedent is platform-side only
  (`apps/platform-server/.../payment-webhook/webhook.routes.ts`:
  public route, raw body, adapter verifies signature, one
  transaction per event, idempotent ingest) — the email receiver is
  the tenant server's first public webhook route; mirror that shape.
- **Registry shape — confirmed.** Single source
  `packages/contracts/src/modules/registry.ts` (`MODULES`);
  permissions, activity-log actions and sidebar derive from it.
  Core resources use `product: "core"` (SPEC §8 wording corrected);
  `campaign` is `product: "crm"` with sidebar entry. EMAIL-P1-03
  adds `email: { product: "core", actions: list/read/create/update/
  delete }` (no sidebar) and a permission-bearing `send` action on
  `campaign`. Registry changes are seed-applied, no migration.

## Commands (verified 2026-12-05, script names from package.json)

Root (`avuny-books`, pnpm 11.25.0): `pnpm build`, `pnpm lint`,
`pnpm typecheck`, `pnpm test:int`, `pnpm test:e2e`. Tenant server
(`@avuny/books-server`): `pnpm --filter @avuny/books-server
typecheck|lint|test|test:int`. Contracts/db/entitlements typechecks
run through the root turbo pipeline (`pnpm typecheck`). No email
module exists yet; EMAIL-P1 records its exact filter commands here
once the packages land.

## Acceptance checklist (SPEC §11 — EMAIL-AC1–EMAIL-AC11)

- [ ] EMAIL-AC1 Suppressed/hard-bounced addressee refused + recorded
  (= P2-AC1)
- [ ] EMAIL-AC2 Send-time snapshot; history never rewritten (= P2-AC2)
- [ ] EMAIL-AC3 Delivery/bounce/complaint/unsubscribe tracked per send
  and per campaign (= P2-AC3)
- [ ] EMAIL-AC4 No-consent address refused at enqueue and dispatch
- [ ] EMAIL-AC5 One-click unsubscribe immediate + org-scoped
- [ ] EMAIL-AC6 Hard bounce/complaint → global suppression
- [ ] EMAIL-AC7 Volume quota refused whole / consumed exactly
- [ ] EMAIL-AC8 Module gate, `send:campaign`, tenant isolation
- [ ] EMAIL-AC9 Transactional isolation (suppression + identity)
- [ ] EMAIL-AC10 Webhook signature + idempotency
- [ ] EMAIL-AC11 en/ar parity, RTL unsubscribe landing, screenshots
