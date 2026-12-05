# Test plan — Email (phase-2 sending infrastructure)

Companion to `SPEC.md` §11 (EMAIL-AC1–AC11) and
`IMPLEMENTATION-PLAN.md`. CI is the only proof for integration and e2e
tests. No live provider calls in CI: dispatch is proven against the
capture adapter (following `CaptureMessageSender` in the tenant
`messaging` module) and webhook handling against signed Resend fixtures
(provider settled in D-EMAIL-1). A sandbox-key manual send is recorded as
evidence when D-EMAIL-2 DNS exists; it never replaces a named test.

## Acceptance criteria to tests

| Criterion | Proven by | Phase |
|---|---|---|
| EMAIL-AC1 (= P2-AC1) suppressed/hard-bounced refused + recorded | Int: enrol suppressed + hard-bounced addresses, send, assert `SUPPRESSED` rows, zero capture-adapter calls for them, suppression rows exist | P2 (service), P3 (send path) |
| EMAIL-AC2 (= P2-AC2) send-time snapshot | Int: send, then edit lead snapshot / remove recipient / rename party; assert send recipient rows unchanged | P3 |
| EMAIL-AC3 (= P2-AC3) event tracking per send/campaign | Int: signed webhook fixtures (delivered/bounced/complained/unsubscribed) applied; send + campaign report counts match | P2, P3 |
| EMAIL-AC4 no-consent refused twice | Int: no-consent address refused at enqueue; consent withdrawn between enqueue and dispatch → refused at dispatch | P2, P3 |
| EMAIL-AC5 one-click unsubscribe | Int: header POST + landing GET with valid token → consent withdrawn + org suppression; next send refused; other org unaffected; bad token → `EMAIL_UNSUBSCRIBE_TOKEN_INVALID`, nothing changes | P2 |
| EMAIL-AC6 global bounce/complaint suppression | Int: hard-bounce webhook from org A send; org B send to same address refused; tenant cannot delete the global entry (`EMAIL_SUPPRESSION_GLOBAL`) | P2, P3 |
| EMAIL-AC7 volume quota | Int: plan limit fixtures; over-quota send refused whole, nothing consumed, no batch; in-quota send consumes exactly deliverable count | P3 |
| EMAIL-AC8 gate/permissions/isolation | Int: CRM disabled → `CRM_MODULE_DISABLED`, queued batch cancelled, data retained; no `send:campaign` → refused, reads OK; cross-org access to sends/suppressions/consents → not found | P2, P3, P5 |
| EMAIL-AC9 transactional isolation | Int: marketing suppression present → OTP/invitation capture sends still succeed; marketing dispatch uses marketing identity env, never transactional | P3 |
| EMAIL-AC10 webhook safety | Unit + int: unsigned/bad-signature/replayed events change nothing; valid event applies once (provider event id unique) | P2 |
| EMAIL-AC11 en/ar + screenshots | Parity script over contracts locales; unsubscribe landing en/ar RTL check; inspected screenshots en/ar × light/dark × desktop/mobile attached to the P4 PR | P1 (parity), P4 |

## Business rules to tests

- EMAIL-R1 stream split → EMAIL-AC9 + adapter config unit tests
  (separate key/from env names; unconfigured marketing adapter refuses
  with `EMAIL_NOT_CONFIGURED`, EMAIL-R11).
- EMAIL-R2/R3 check-twice → EMAIL-AC1/AC4 dispatch-time cases.
- EMAIL-R4 soft-bounce escalation → int: three soft bounces across
  sends write the per-org suppression; two do not.
- EMAIL-R5 unsubscribe finality → re-enrol after unsubscribe still
  refused; only a new consent grant re-enables.
- EMAIL-R6 dedupe/snapshot → same address via lead + party in one
  campaign = one dispatch, one `DUPLICATE` row; zero-deliverable send
  refused `EMAIL_NO_RECIPIENTS`, no quota consumed.
- EMAIL-R7 identity → rendered From/reply-to assertions in capture
  adapter payloads; settings validation rejects malformed reply-to.
- EMAIL-R8 quota → EMAIL-AC7.
- EMAIL-R9 module gate → EMAIL-AC8; re-enable restores reads/history,
  cancelled batches stay cancelled.
- EMAIL-R10 audit → one audit entry per send acceptance/cancellation,
  suppression write/removal, consent transition; bodies/address lists
  absent from audit payloads.
- EMAIL-R12 webhook order/idempotency → out-of-order events (delivered
  after bounced) leave the terminal state correct per occurred-at.

## Unit tests

- Address normalization (case/whitespace variants collapse to one key).
- Merge-field rendering + unknown-field refusal; HTML sanitization
  allowlist; unsubscribe injection into text and HTML.
- Unsubscribe token sign/verify (tamper, expiry, wrong org).
- Provider adapter request shaping (headers, metadata recipient id,
  List-Unsubscribe) against a stubbed fetch.
- Consent/suppression predicate (`isDeliverable`) truth table:
  global vs org scope, removed entries, withdrawn consent.
- Error-code → HTTP mapping completeness for SPEC §6.6.

## Integration tests

- Full campaign send flow with capture adapter: create campaign →
  activate → enrol lead + party recipients → send → worker dispatch →
  webhook fixtures → report counts. Sales disabled variant: same flow
  creates no Sales document (cf. CAM-P4).
- Recipient resolution: lead without email → `NO_ADDRESS`; party
  without service email → `NO_ADDRESS`; cross-org enrolment impossible
  (existing campaign rule) and cross-org send/suppression access
  isolated.
- Worker safety: concurrent dispatch claims never double-send a
  recipient; provider 5xx retries with backoff then `FAILED`;
  provider 4xx per-recipient failure does not fail the batch.
- Quota ledger: consumption rows match deliverable counts; refusal
  leaves the ledger untouched.
- Migration applies clean on fresh DB and on top of dev (P1).

## Web unit tests

- Send dialog validation (subject/body required, merge-field hints,
  counts summary states, disabled states by permission/status).
- Sends tab + report count rendering incl. rate denominators.
- Suppression/consent views: global entries read-only + marked;
  removal confirmation; settings form validation.
- en/ar copy presence for every new key (parity script in CI).

## E2E tests

- Campaign send journey with capture outbox (gated on CRM entitlement,
  like the other campaign journeys): compose → send → history shows
  counts → unsubscribe link from captured message → landing confirms →
  second send suppresses the address.
- Permission-denied journey: viewer without `send:campaign` sees no
  send action and the API refuses.
- Module-disabled journey: send action absent/refused with CRM off.

## Manual verification

- Sandbox provider send to owner-controlled inboxes once D-EMAIL-2 DNS
  is live: inbox placement, From/reply-to rendering, one-click
  unsubscribe in a real mail client, bounce of a deliberately bad
  address feeding global suppression. Recorded in PROGRESS.md
  verification log with date; never a substitute for named tests.
- Screenshot matrix inspected before P4 merge (en/ar, light/dark,
  desktop/mobile) for send dialog, sends tab, settings, suppression
  and consent views, unsubscribe landing.
