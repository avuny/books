# PROGRESS — Email (phase-2 sending infrastructure)

## How to use this file

Live tracker for `SPEC.md` + `IMPLEMENTATION-PLAN.md`. Tick nothing
without evidence (PR link, head SHA, CI result, screenshot). Update in
the same commit as the work. Owner decisions are recorded in the
decision log with date + source; a recommendation is not a decision.

## Next action

Decisions are answered (2026-12-05, below). Next: spec PR #781 review
+ merge, EMAIL-P0-02 repository verification, then EMAIL-P1.
Implementation also waits on the user's post-warning local-clone
go-ahead; go-live additionally waits on the owner DNS records
(D-EMAIL-2). Support ticketing (D-CRM-11b) is next after email; do not
start it in parallel.

## Status board

| Phase | Scope | Tasks | Gate | State |
|---|---|---|---|---|
| EMAIL-P0 | Decisions + repository verification | 1 / 2 | EMAIL-G0 | decisions approved 2026-12-05; verification pending |
| EMAIL-P1 | Contracts, database, registry, provider adapter | 0 / 4 | EMAIL-G1 | not started |
| EMAIL-P2 | Suppression, consent, unsubscribe, webhooks | 0 / 3 | EMAIL-G2 | not started |
| EMAIL-P3 | Send pipeline + campaign send endpoint | 0 / 3 | EMAIL-G3 | not started |
| EMAIL-P4 | Web UI | 0 / 4 | EMAIL-G4 | not started |
| EMAIL-P5 | Hardening and acceptance | 0 / 2 | EMAIL-G5 | not started |

Total: 1 / 18 tasks. Direction recorded 2026-12-05 (#479 comment
7435741774); CRM quality pass (#738) paused by the same direction.

## Tasks

### EMAIL-P0 — Decisions and verification · PLAN §4

- [x] EMAIL-P0-01 Owner answers to D-EMAIL-1…10 recorded below.
  Asked on #479 comment 7435774929; approved 2026-12-05 11:47 EET
  (PR #781 comment 7435934342, wamid in decision log). Gate EMAIL-G0
  (decisions) passed.
- [ ] EMAIL-P0-02 Repository verification (SPEC §13): adapter seams,
  queue pattern + Worker bindings, Party address contract, quota
  counted consumption, migration-generation state. Findings recorded
  in "Discovery findings" below.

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

## Discovery findings (fill during EMAIL-P0)

- Adapter seams: _pending P0-02_
- Queue pattern + Worker bindings: _pending P0-02_
- Party address contract: _pending P0-02_
- Quota counted consumption: _pending P0-02_
- Migration generation on dev: `drizzle-kit generate` reported broken
  (Fleet Sync #479 comment 7435583660, Bot-004) — re-verify at P1.

## Commands (fill in EMAIL-P0)

_Pending P0-02 (typecheck/lint/test/int/e2e commands for the email
module once it exists)._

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
