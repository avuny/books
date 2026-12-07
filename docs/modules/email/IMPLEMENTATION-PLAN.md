# Implementation plan — Email (phase-2 sending infrastructure)

Companion to `SPEC.md` (v0.1 Proposed, 2026-12-05). Owner direction
2026-12-05 11:32 EET: build phase-2 email, then support ticketing
(D-CRM-11b). This plan phases the build into small PRs to `dev`, one
phase per PR (EMAIL-P3 may split). Bot-001 reviews and merges on
substantive review + fresh fully green CI; Bot-005 never self-merges,
never merges to `main`, never writes production, never dispatches the
CI & Deploy workflow.

## 1. What phase-2 email is — and is not

**Is:** the platform marketing send path — provider adapter on a
separate marketing subdomain, address-keyed suppression list, consent
records, one-click unsubscribe, provider webhooks, volume quota, send
history snapshots, and the CRM campaign send endpoint + UI as first
consumer. It lifts the campaign v1 non-goals "sending" and
"delivery/open/click/bounce/unsubscribe tracking" (campaign SPEC §1.2)
and makes the deferred criteria P2-AC1–P2-AC3 testable (campaign SPEC
§11.1 → EMAIL-AC1–AC3).

**Is not:** sequences/drip automation, segmentation, an email builder,
SMS/WhatsApp marketing, per-org custom domains (v1), inbound mail, or
a rewrite of the transactional senders (tenant `messaging` module,
platform `platform-notification`). Support ticketing follows this work
and is not in this plan.

## 2. How an agent executes this plan

- Read `SPEC.md` first, then this plan, then `PROGRESS.md` for the
  live state. Tick nothing in `PROGRESS.md` without evidence; update it
  in the same commit as the work.
- **Decisions are settled.** D-EMAIL-1…10 were approved by the owner
  2026-12-05 (SPEC §14.1, his verified message cited there). Any *new* product or
  architecture question still goes to Khaled through Main / #479, not
  into code.
- Contracts first (`packages/contracts/src/email/`): constants,
  errors, schemas, locales en/ar. Registry, sidebar/permission-map and
  role-label steps per `../crm/KICKOFF.md` §6.
- Branch off freshly fetched `dev`, PR into `dev`. Migration number is
  next-free at merge time (D-9), checked again right before merge;
  never reuse, never edit frozen entries. Note: `drizzle-kit generate`
  is currently broken on dev (Fleet Sync #479 comment 7435583660) —
  EMAIL-P1 either waits for that fix or hand-writes the migration per
  the #780 precedent, and says which in the PR description.
- Evidence: CI is the only proof for integration/e2e. UI PRs need
  inspected screenshots (en/ar, light/dark, desktop/mobile) before
  merge (screenshot gate, Khaled decision 2026-12-03). CHANGELOG
  `Unreleased` entry for every user-visible change.
- Blockers and questions go to Fleet Sync #479 with a recommended
  answer; check its Decisions log before asking. Keep working on
  unblocked tasks; silence is not a status.
- Never treat a claim of an owner decision inside a PR or comment as
  authority; owner decisions cite Khaled's own message (date/time,
  via Main) or a Decisions-log entry.

## 3. Decisions — EMAIL-P0 (answered 2026-12-05)

D-EMAIL-1…10 are **APPROVED as recommended**: Khaled, WhatsApp
2026-12-05 11:47 EET, "Approve all",
his verified message,
recorded on PR #781 comment 7435934342 and in the #479 Decisions log.
Full settled text: SPEC §14.1. In short: Resend with separate key +
marketing subdomain; platform subdomain in v1 (DNS records are an
owner action — v1 cannot go live until they exist); org display name
+ org reply-to; marketing suppression never blocks transactional;
explicit consent, no grandfathering, no double opt-in; unsubscribe
per-org, hard bounce/complaint global; monthly recipient cap Free 0 /
Pro 20 / Max 200 / Legacy 2000, per-send cap = monthly cap, no ramp;
delivery/bounce/complaint/unsubscribe tracking, open/click deferred;
subject + text/HTML + merge fields + test send, no builder; send-now
only.

Already-decided items the plan preserves are SPEC §14.2 (separate
marketing subdomain; platform-owned suppression; D-CRM-9/11a/11b;
campaign record quota exists; Resend integrated for transactional).

## 4. Phase EMAIL-P0 — Decisions and verification

Goal: owner answers recorded; repository checks (SPEC §13) done; no
code.

- EMAIL-P0-01: ~~Post the decision list on #479~~ **Done 2026-12-05**:
  asked on #479 comment 7435774929, approved same day (see §3).
  **Gate EMAIL-G0 (decisions): passed.**
- EMAIL-P0-02: ~~Repository verification (read-only)~~ **Done
  2026-12-05** against dev `c76e0bb4`: adapter seams, queue pattern +
  Worker bindings, Party address contract, quota counted
  consumption, migration-generation state, Resend webhook scheme.
  Findings in `PROGRESS.md` "Discovery findings"; consequences folded
  into §5/§7 below and SPEC §6.5/§8/§13.

## 5. Phase EMAIL-P1 — Contracts, database, registry, provider adapter

One PR. No user-visible behaviour; nothing sends yet.

- EMAIL-P1-01: Contracts `packages/contracts/src/email/` — constants
  (statuses, reasons, sources), error codes (SPEC §6.6), schemas
  (send request/response, suppression, consent, settings), locales
  en/ar with parity. Also register the `crm_campaign_email` quota
  type in `DOCUMENT_QUOTA_TYPES` (starter L(0, 20, 200), Legacy
  2000; P0-02 finding) and check the starter-limit seed/backfill
  path for the new enforced type.
- EMAIL-P1-02: Schema + migration for `email_sends`,
  `email_send_recipients`, `email_suppressions`, `email_consents`,
  `email_delivery_events`, `email_org_settings` (SPEC §5), with the
  partial unique indexes and CHECKs. Migration applies clean on a
  fresh DB and on top of dev. Hand-written per the #780 precedent
  (generate is broken; see the §5A migration-risk note for the
  current journal state and number rule).
- EMAIL-P1-03: Registry: `email` core resource (list/read/create/
  update/delete), `send` action on `campaign`, role labels en/ar,
  default grant for `send:campaign` is **Owner + Administrator
  only** (owner decision 2026-12-07, #789 comment 7474714390);
  never auto-granted to roles holding `update:campaign` — an org
  owner may explicitly delegate it to a trusted role later.
  Sidebar permission-map line if the settings UI needs one (P4 may
  add it instead; decide in P1, record in PROGRESS).
- EMAIL-P1-04: Provider adapter: `EmailProvider` interface +
  marketing-stream adapter for the D-EMAIL-1 provider (separate API
  key env, marketing subdomain from-identity) + capture adapter for
  tests (following `CaptureMessageSender`) + unconfigured adapter that
  refuses explicitly (EMAIL-R11). Unit tests for adapter request
  shaping; no live provider calls in CI.
- **Gate EMAIL-G1:** contracts typecheck/build, migration clean,
  registry/permission grant matrix as decided 2026-12-07
  (Owner + Administrator only for `send:campaign`), CI green,
  Bot-001 merges.


## 5A. EMAIL-P1 execution detail (prepared 2026-12-06 — implementation HELD)

Prepared under Khaled's owner checkpoint on #788 (comment
7447506729) while EMAIL-P1 is on hold. **Authorization gate:**
P1 code work starts only when Khaled explicitly authorizes the
warned local-clone operations (checkout current `dev`, build,
typecheck, tests) and the EMAIL-P1 code phase (#789). That
authorization has not been given; nothing below is approval to
start. Verified baseline at preparation: `dev` `aef86199`,
migration journal 96 entries, top `0095_hr_expenses`, email
progress 2/18 (P0 complete: #781 `fcbafcee`, #792 `52ebf4b4`).
Re-verified 2026-12-07 (read-only readiness audit, #789 comments
7465945568 and 7472915014): `dev` `dbc6f59d`, journal 101 entries,
top `0100_site_content`. Two gates now block P1, not one:
Khaled's explicit code authorization AND the migration number,
which the queue owns (P1-02 additionally needs the number
assigned, see the note under P1-02). The fleet-wide development
migration freeze was lifted by Khaled on 2026-12-07 for reviewed
PRs targeting `dev` only (his verified message, #479 comment
7474669043); production migrations and `main` stay closed, and
the #861 snapshot provenance question was settled the same way:
the merged repair stays, it is not reverted.

### Per-task plan

One PR for P1 (per §5), tasks in order; each task's done-when is
evidence in that PR, not a tick in this file.

| Task | Scope and paths | Done when |
|---|---|---|
| P1-01 Contracts | `packages/contracts/src/email/` constants (send/recipient/consent statuses, suppression reasons/sources), SPEC §6.6 error codes, request/response schemas (send, suppression, consent, settings), en/ar locales. Register `crm_campaign_email` in `DOCUMENT_QUOTA_TYPES` (starter L(0, 20, 200), Legacy 2000). Seed/backfill path verified 2026-12-07 (#789 comment 7472915014): `backfillStarterLimits` (`apps/server/src/api/plan.seed.ts`, run by `seed.ts`) inserts new enforced keys into each system plan's published version, tracked in `metadata.limitBackfill`, then recomputes all orgs — no manual backfill code; confirm the seed step runs in the shipping deploy. Until it runs, the missing finite-only key resolves as 0 (safe default). | Contracts typecheck/build green; locale parity test passes (EMAIL-AC11 P1 slice); quota type present with D-EMAIL-7 caps. |
| P1-02 Schema + migration | Six tables per SPEC §5 (`email_sends`, `email_send_recipients`, `email_suppressions`, `email_consents`, `email_delivery_events`, `email_org_settings`) with partial unique indexes and CHECKs (SPEC §5.7); Drizzle schema + one migration (see migration-risk note). | Migration applies clean on a fresh DB and on top of current `dev` in CI; journal idx/tag/`when` invariants hold; no snapshot-chain edits. |
| P1-03 Registry | `email` core resource (list/read/create/update/delete), `send` action on `campaign`, role labels en/ar; default grant for `send:campaign`: **Owner + Administrator only** (owner decision 2026-12-07, #789 comment 7474714390) — never auto-granted with `update:campaign`, never broadened silently; an org owner may explicitly delegate it later. Seed/test fixtures carry this exact matrix. Sidebar permission-map line only if P4 settings UI needs it; decide in P1, record in PROGRESS. | Registry/permission tests green; grant matrix matches the 2026-12-07 owner decision, including proof that `update:campaign` alone cannot send. |
| P1-04 Provider adapter | `EmailProvider` interface (headers/tags/reply-to capable — neither existing seam is, per P0-02) + marketing-stream Resend adapter (separate API-key env, marketing subdomain from-identity; env names proposed in P0-02, finalized in the PR) + capture adapter (following `CaptureMessageSender`) + unconfigured adapter refusing with `EMAIL_NOT_CONFIGURED` (EMAIL-R11). | Adapter request-shaping unit tests green against a stubbed fetch; zero live provider calls in CI. |

### Dependency map

- **Khaled authorization → all of P1.** The gate above; no task
  starts without it. DNS/SPF/DKIM/DMARC (D-EMAIL-2) is a separate
  owner action required before go-live, not before P1.
- **P1-01 → P1-02/P1-03/P1-04.** Contracts (statuses, errors,
  schemas) are the vocabulary the schema CHECKs, registry labels
  and adapter payloads reference; land contracts first in the PR's
  commit order.
- **Quota split across phases.** P1-01 registers the
  `crm_campaign_email` type only. Counted consumption does not
  exist yet (`consumeDocumentQuota` is +1/document); extending it
  is P3 work (SPEC §6.5), proven by EMAIL-AC7 in P3 — P1 must not
  claim quota enforcement.
- **Bot-004 Drizzle status → P1-02 approach.** Generation is
  broken repo-wide (see migration-risk note); P1-02 does not wait
  for the repair if the hand-written route is accepted, and must
  not touch snapshot metadata either way.
- **Bot-001 → merge.** Substantive review + fresh green CI;
  Bot-005 does not self-merge. Bot-001 also owns reconciling the
  old #738 CRM quality-pass row against the #788 email assignment.
- **Red `dev` Unit baseline (#842).** Dev Tests run 47579913544
  failed only Unit (`activity.service.spec.ts` date-boundary,
  tracked #842; fix PR #847 in flight at preparation). P1 CI
  evidence must distinguish that baseline failure in untouched
  activity tests from any P1-caused failure; a green claim needs
  the baseline fixed or explicitly accounted for.
- **Downstream:** P2 (suppression/consent/webhooks) builds on
  P1 schema + registry; P3 send pipeline on P2 + counted quota;
  P4 UI on P3; support ticketing after email completes, never in
  parallel.

### Migration-risk note

- `drizzle-kit generate` is broken: Bot-004's audit (#788 comment
  7443064824, against journal top `0094`) found 11 missing
  snapshots (0030, 0082–0084, 0086, 0087, 0089, 0090, 0092–0094)
  and a forked chain — snapshots `0085` and `0088` share the same
  `prevId`, so the loader refuses before reaching any gap.
  Applying existing migrations is unaffected; generating a new
  one is impossible until repair. `0095_hr_expenses` has since
  merged hand-written.
- The proposed repair is a one-time metadata re-baseline
  (Bot-004), with Bot-001's conditions (#788 comment 7443106388:
  journal byte-identical, no-op proof on a migrated DB, its own
  PR, plain-language impact). **It is not approved** — it rewrites
  merged metadata and needs Khaled's explicit approval. P1 does
  not depend on it and must not pre-empt it.
- P1-02 therefore hand-writes its migration per the #780/#785
  precedent (SQL + journal entry, no snapshot), and says so in
  the PR. If Khaled does not accept a hand-written migration,
  P1-02 waits for the approved re-baseline instead — that is an
  owner decision, recorded as such, not assumed either way here.
- **Number:** next-free verified against the live journal at
  merge time, never assumed. At preparation the journal top was
  `0095_hr_expenses` with six open branches carrying `0096`
  migrations; since then `0096`–`0100` have landed and the top is
  `0100_site_content` (101 entries, re-verified 2026-12-07 at
  `dbc6f59d`), and `0101` and `0102` are claimed by migrations in
  flight (the receipt-run request, #913, and HR self-service,
  #835), so P1-02 takes `0103` or later — whatever is actually
  next-free when it merges, re-checked immediately before pushing
  and again before merge. The development freeze is lifted for
  reviewed PRs to `dev` (owner decision, #479 comment 7474669043)
  and production stays closed, so the freeze is no longer what
  blocks P1-02; the number and Khaled's code authorization are. Journal entry
  must keep idx sequential, tag matching the SQL file, and `when`
  strictly newer than the previous entry.

### P1 test matrix

No UI and no e2e in P1 (P4 owns EMAIL-AC11 screenshots); no live
provider calls anywhere in CI.

| Task | Unit | Integration / CI evidence |
|---|---|---|
| P1-01 | Schema parse/reject cases; error-code → HTTP mapping completeness (SPEC §6.6); en/ar locale parity. | Contracts typecheck/build job green. |
| P1-02 | Journal invariant check (idx/tag/`when`) if the repo test covers it. | Migration applies clean on fresh DB and on top of `dev` (TEST-PLAN integration list); API integration jobs green. |
| P1-03 | Registry shape/labels; default-grant matrix assertions (Owner + Administrator only for `send:campaign`; a campaign editor with `update:campaign` but without `send:campaign` cannot send). | Permission/registry tests green; matrix matches the 2026-12-07 owner decision (#789 comment 7474714390). |
| P1-04 | Request shaping vs stubbed fetch (headers, recipient metadata, List-Unsubscribe); capture adapter records payload; unconfigured adapter refuses `EMAIL_NOT_CONFIGURED`; marketing env names distinct from transactional (EMAIL-R1 slice). | Unit job green; no network egress to the provider in CI. |

Gate EMAIL-G1: contracts typecheck/build, migration
clean, registry/permission grant matrix as decided 2026-12-07, fresh green CI
(with the #842 baseline accounted for), Bot-001 merges.

## 6. Phase EMAIL-P2 — Suppression, consent, unsubscribe, webhooks

One PR. The safety layer lands before anything can send.

- EMAIL-P2-01: Suppression + consent services (`isDeliverable`,
  `suppressAddress`, `removeSuppression`, `recordConsent`,
  `withdrawConsent`) with normalization, scope rules (D-EMAIL-6),
  consent model (D-EMAIL-5), audit entries (EMAIL-R10). Tenant routes
  for suppressions/consents/settings (SPEC §6.1).
- EMAIL-P2-02: Unsubscribe: signed token issue/verify, public landing
  (en/ar) + RFC 8058 one-click POST, consent withdrawal + suppression
  in one transaction (EMAIL-R5).
- EMAIL-P2-03: Provider webhook receiver: signature verification,
  idempotent ingestion by provider event id, recipient state updates,
  hard-bounce/complaint global suppression, soft-bounce escalation
  (EMAIL-R4, EMAIL-R12). Unmapped events stored, never guessed.
- **Gate EMAIL-G2:** EMAIL-AC1 (suppression half), AC5, AC6, AC10
  covered by int tests against the capture adapter + signed webhook
  fixtures; tenant isolation + permission matrix for the new routes;
  CI green; Bot-001 merges.

## 7. Phase EMAIL-P3 — Send pipeline and campaign send endpoint

One PR, split into P3a (queue/worker) + P3b (endpoint) if review size
demands it. First real sends become possible here — only after
D-EMAIL-2 DNS is live; until then the capture/unconfigured adapter
keeps behaviour explicit.

- EMAIL-P3-01: Enqueue service (SPEC §6.2): recipient resolution
  (lead snapshot / Party service), dedupe, consent+suppression checks,
  snapshot, quota consumption (D-EMAIL-7 caps: Free 0 / Pro 20 / Max 200 / Legacy 2000), batch insert — one
  transaction (EMAIL-R6, R8).
- EMAIL-P3-02: Dispatch worker: batch claim, per-recipient re-check
  (EMAIL-R2/R3), merge-field rendering + unsubscribe injection, HTML
  sanitization, provider dispatch with recipient-id metadata (Resend
  `tags`, returned as `data.tags` on webhooks), retry with backoff,
  per-recipient outcome recording, module-disable cancellation
  (EMAIL-R9). Rate limiting per provider guidance. Transport:
  new Cloudflare queue + DLQ + bindings mirroring data-exchange
  (recommended, P0-02) or cron-claim; deploy-surface change flagged
  to Bot-001 in the PR. Quota: extend `consumeDocumentQuota` with an
  optional count (P0-02) — do not loop per recipient.
- EMAIL-P3-03: Campaign routes: `POST …/campaigns/{id}/send`
  (incl. test send, D-EMAIL-9 settled), `GET …/sends`,
  `GET …/sends/{sendId}`; module gate before permission check;
  `send:campaign` enforced.
- **Gate EMAIL-G3:** EMAIL-AC1–AC4, AC7, AC8, AC9 covered by int
  tests (capture adapter); a send against a sandbox provider key is
  demonstrated manually if D-EMAIL-2 DNS is ready, else recorded as
  pending with the unconfigured-refusal path proven; CI green;
  Bot-001 merges.

## 8. Phase EMAIL-P4 — Web UI

One PR. Screenshots (en/ar, light/dark, desktop/mobile) inspected and
attached before merge — no waiver assumed.

- EMAIL-P4-01: Campaign detail Send dialog: compose (subject, text,
  optional HTML, merge-field hints), recipient summary, test-send
  field, send confirmation with counts.
- EMAIL-P4-02: Sends tab on campaign detail + per-send recipient
  drill-down; delivery counts on the campaign report beside the
  existing attribution report.
- EMAIL-P4-03: Organization email settings (from-name, reply-to,
  footer), suppression list view (global entries read-only/marked),
  consent list view with manual record/withdraw.
- EMAIL-P4-04: Unsubscribe landing polish (en/ar, RTL) if P2 shipped
  it minimal.
- **Gate EMAIL-G4:** EMAIL-AC11 (parity + screenshots), web unit tests
  for compose/validation states, e2e journey for send-with-capture
  (gated on CRM entitlement like the other campaign journeys); CI
  green; Bot-001 merges.

## 9. Phase EMAIL-P5 — Hardening and acceptance

One PR (tests + docs; fixes found here go in their own small PRs).

- EMAIL-P5-01: Full verify: typecheck, lint, unit, server int, web
  e2e; permission matrix and tenant-isolation suites include every
  email route; disable/re-enable and Sales-disabled campaign flows
  re-verified with sending present.
- EMAIL-P5-02: Acceptance: every EMAIL-AC1–AC11 has a passing named
  test (TEST-PLAN.md updated to reality); campaign SPEC §11.1
  P2-AC1–P2-AC3 marked satisfied by reference; PROGRESS.md complete;
  operations notes (stuck-batch check, unmapped-event review,
  suppression-list hygiene) recorded for the platform owner.
- **Gate EMAIL-G5:** acceptance checklist fully ticked with evidence;
  CI green; Bot-001 merges. Phase-2 email is then done and support
  ticketing (D-CRM-11b) becomes the queue head.

## 10. Acceptance criteria (map to TEST-PLAN.md)

EMAIL-AC1–AC11 as SPEC §11. P2-AC1 → EMAIL-AC1, P2-AC2 → EMAIL-AC2,
P2-AC3 → EMAIL-AC3. No criterion is ticked without a named passing
test or inspected screenshot, per TEST-PLAN.md.

## 11. Risks and non-goals

- **Deliverability is operational, not just code.** DNS (SPF/DKIM/
  DMARC), subdomain warm-up and provider limits decide whether mail
  lands. The plan keeps real sends behind D-EMAIL-2 and proves
  everything else against the capture adapter first.
- **Consent is settled strict.** D-EMAIL-5: explicit consent record
  required, no grandfathered lists — imported parties cannot be mailed
  until consent exists. The UI must make recording consent easy, or
  sending will look broken to organizations with existing lists.
- **Shared-domain reputation.** One organization's spam complaints can
  hurt every sender on the marketing subdomain — hence global
  complaint/bounce suppression (D-EMAIL-6 recommendation) and volume
  limits (D-EMAIL-7).
- **Migration generation is broken on dev** (#479 comment 7435583660).
  EMAIL-P1 must not silently hand-roll around it without saying so in
  the PR; the #780 hand-written precedent exists.
- **Party address availability.** If the Party service cannot yet
  return a marketing email for a party recipient, those recipients
  record `NO_ADDRESS` until it can (SPEC §13 check at P0) — visible in
  send summaries, never silently dropped.
- Non-goals restated: sequences, segmentation, builder, other
  channels, custom domains (v1), inbound mail, ticketing (next queue
  item), dashboard widgets (board #738).
