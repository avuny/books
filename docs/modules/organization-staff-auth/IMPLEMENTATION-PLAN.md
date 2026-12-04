# Organization Staff Accounts & POS Cashier Authentication — Implementation Plan

> Companion: SPEC v1.0 · Architecture: ORGANIZATION-STAFF-AUTH · ADR 0002

## 1. Execution rules

This is a cross-module initiative, not a new identity module. Work must stay in the existing source owners: Organization User, Organization Invitation, Role, Auth, POS, App Modes and Sync.

- One issue per bounded task and normally one PR per issue.
- Branch from current dev; every PR targets dev and references the owning issue and tracker #703.
- Do not start an unassigned issue or infer ownership from area labels. Khaled allocates bots/humans.
- Existing POS issues remain authoritative for register/shift/permission/checkout work.
- No schema migration until the owning issue documents constraint/index/FK inspection, migration-journal preflight and fresh/legacy test fixtures.
- An open PR is In Review, not Done. A task is Done only after merge and evidence.

## 2. Dependency graph

P0 — staff-auth architecture decisions (#705)
  ├─ P1 role grant (#706) → P2 invitation username (#707)
  ├─ P3 PIN credentials (#708)
  └─ P4 scoped session context (#709) → P7 organization login (#712)

P5 trusted terminal (#710) consumes POS register #683 and coordinates with #684.
P6 PIN authentication (#711) depends on P3 + P4 + P5 + POS permission #682 + register #683.
P8 staff UI (#713) depends on P1 + P2 + P3.
P9 POS unlock/switch UI (#714) depends on P5 + P6 + POS #683/#684/#685.
P10 hardening (#715) depends on P1–P9 and coordinates with POS #688 and Sync.

P2 depends on P1 because the invitation path must not provision a role through an unchecked helper. P3 can be implemented independently of the invitation username field once P0 has settled the credential security design; P8 joins both. P4 preserves global auth compatibility. P5 consumes, rather than owns, the POS register model. P6 depends on a trusted terminal and a POS-owned permission boundary. P7 depends on membership usernames and scoped sessions. P9 integrates into POS's existing UI instead of recreating checkout.

## 3. Existing work reused / coordination dependencies

| Existing work | Reuse / dependency |
|---|---|
| Organization User module | Membership lifecycle, username update, active status, plan member limits, add/reactivate member |
| Organization Invitation module | Verified identity matching, invitation token, resend/revoke/decline and acceptance |
| Role module | Existing effective permission resolver, grantsAll, owner behavior, cache invalidation and audit |
| Auth module | Global password verification, session/token refresh, revoke and audit |
| App Modes | Virtual access:mode for navigation only |
| POS tracker #656 | Existing cross-domain POS plan |
| POS P0/P1/P2/P3/P4 (#681–#685) | Permission boundary, register, shift and cashier workspace |
| Sync module | Generic capture/outbox/promotion and server replay checks; not proof of offline POS |
| Shared ERP tracker #653 | Cross-domain Branch/Treasury/POS coordination |

## 4. Phase plan and gates

### P0 — Staff-auth architecture and security decisions · [#705](https://github.com/avuny/books/issues/705)

**Outcome:** no unresolved design assumption blocks schema/auth implementation.

- [ ] P0-01 Trace global sign-in, refresh, cookie, middleware, session revocation and auth audit.
- [ ] P0-02 Trace org-context resolution, membership active/global account/org status checks.
- [ ] P0-03 Decide session row extension vs server-owned session-context record.
- [ ] P0-04 Coordinate terminal/register boundary with POS #681/#683; do not duplicate register ownership.
- [ ] P0-05 Verify Cloudflare Worker KDF/pepper feasibility and durable lockout/rate-limit design.
- [ ] P0-06 Decide invitation username conflict/reservation and acceptance recovery.
- [ ] P0-07 Decide invitation role-grant revalidation timing and atomic failure behavior.
- [ ] P0-08 Reconcile generic Sync with POS's current online-only release baseline.
- [ ] P0-09 Decide whether POS PIN eligibility is derived from role/entitlement or persisted as an explicit invitation/member opt-in; it never grants business permission.
- [ ] P0-10 Record each owner decision and security consequence.
**Gate P0:** architecture decisions are recorded by the owner; no guessed session, KDF, terminal or offline design.

### P1 — Shared role-grant authorization · [#706](https://github.com/avuny/books/issues/706)

**Outcome:** one authorization policy governs regular role assignment and invitation role provisioning.

- [ ] P1-01 Extract the existing actor/target/role/grantsAll checks into a shared Role service policy.
- [ ] P1-02 Apply it to normal setMemberRoles and invitation role selection/acceptance as specified by P0.
- [ ] P1-03 Remove or constrain unchecked internal assignRole usage.
- [ ] P1-04 Ensure invitation acceptance and role persistence cannot leave inconsistent state.
- [ ] P1-05 Add regression tests for owner, non-owner, self-change, deny, privilege escalation and failure.
**Gate P1:** both paths have identical grant authority and rollback/recovery evidence.

### P2 — Invitation organization username · [#707](https://github.com/avuny/books/issues/707)

**Outcome:** invited staff receives the administrator-selected org username.

- [ ] P2-01 Extend invitation contract/DTO/storage with optional organization username (or the P0-approved representation).
- [ ] P2-02 Validate normalization and pending/member username conflicts safely.
- [ ] P2-03 Pass selected username into organizationUserService.addMember for create/reactivate.
- [ ] P2-04 Keep invitation pending/recoverable on collision; never silently generate a fallback after explicit selection.
- [ ] P2-05 Preserve verified identity checks, expiry, resend/revoke/decline and limits.
- [ ] P2-06 Carry the optional PIN eligibility intent into the membership lifecycle using the P0-approved representation.
- [ ] P2-07 Update owner module SPEC/TODO and tests.
**Gate P2:** new and existing users accept with the intended membership username; conflict and reactivation tests pass.

### P3 — Membership POS PIN credential lifecycle · [#708](https://github.com/avuny/books/issues/708)

**Outcome:** one independently revocable PIN credential per eligible organization membership.

- [ ] P3-01 Finalize credential record and same-org composite FK/unique constraints.
- [ ] P3-02 Implement KDF + pepper in a verified Worker-compatible runtime.
- [ ] P3-03 Implement self-enrollment/change and admin reset/revoke-to-re-enroll.
- [ ] P3-04 Implement durable membership/terminal abuse controls and localized errors.
- [ ] P3-05 Audit safely; prevent hashes/secrets from appearing in DTOs/logs.
- [ ] P3-06 Enforce the approved PIN eligibility policy independently from POS permissions.
- [ ] P3-07 Enforce membership deactivation/global suspension interactions.
**Gate P3:** credential, hashing, rate-limit, audit and schema tests pass.

### P4 — Server-enforced session context · [#709](https://github.com/avuny/books/issues/709)

**Outcome:** global, organization and POS session purposes are distinguishable and enforced.

- [ ] P4-01 Implement the P0-selected context storage and immutable scope fields.
- [ ] P4-02 Extend auth middleware/repository to load context for every protected request.
- [ ] P4-03 Preserve global login/refresh/logout/session-list behavior.
- [ ] P4-04 Enforce org/member boundary for organization sessions.
- [ ] P4-05 Enforce POS-purpose route allowlist and required terminal binding for POS sessions.
- [ ] P4-06 Propagate scope unchanged across refresh or disallow refresh for POS per approved policy.
- [ ] P4-07 Revoke/reject sessions after account/org/member lifecycle changes.
**Gate P4:** route matrix proves global compatibility, org isolation and POS API confinement.

### P5 — Trusted terminal binding · [#710](https://github.com/avuny/books/issues/710)

**Outcome:** POS exposes an authenticated, revocable terminal/register context to the Auth flow.

- [ ] P5-01 Reuse POS register/device source-of-truth from #683.
- [ ] P5-02 Implement enrollment, opaque credential rotation, revocation and last-seen lifecycle if absent.
- [ ] P5-03 Expose a minimal server-only validation port to Auth; never trust client org/register values.
- [ ] P5-04 Revoke active POS sessions when the trusted terminal is revoked.
**Gate P5:** correct org/register binding and terminal revocation are proven by integration tests.

### P6 — POS cashier PIN authentication · [#711](https://github.com/avuny/books/issues/711)

**Outcome:** username + membership PIN on a trusted terminal produces only a POS-scoped cashier session.

- [ ] P6-01 Resolve org username only inside trusted terminal organization.
- [ ] P6-02 Verify membership PIN and durable abuse controls.
- [ ] P6-03 Validate account/org/member, POS entitlement, permission and register/branch/shift scope.
- [ ] P6-04 Issue POS-purpose session using P4; no unrestricted global tokens.
- [ ] P6-05 Derive cashier attribution server-side and audit safely.
**Gate P6:** auth and POS API integration tests prove no account enumeration or scope bypass.

### P7 — Organization username/global password sign-in · [#712](https://github.com/avuny/books/issues/712)

**Outcome:** organization context + organization username + existing global password.

- [ ] P7-01 Resolve host/subdomain to a validated organization before username lookup.
- [ ] P7-02 Verify active membership and linked global user's existing password hash.
- [ ] P7-03 Create organization-bound context using P4.
- [ ] P7-04 Preserve global email/phone login and multi-org switcher.
**Gate P7:** multi-organization and host/context isolation tests pass.

### P8 — Staff management and PIN UX · [#713](https://github.com/avuny/books/issues/713)

**Outcome:** existing member/invitation screens support org username and safe PIN lifecycle.

- [ ] P8-01 Extend current invitation/member UI; do not create a second directory.
- [ ] P8-02 Show role and App Mode implications without overstating permissions.
- [ ] P8-03 Add secure member self-enrollment/change and admin reset/revoke UX.
- [ ] P8-04 Add en/ar, RTL, accessibility and responsive behavior.
**Gate P8:** web journeys and visual/locale evidence pass.

### P9 — POS unlock and cashier switching UX · [#714](https://github.com/avuny/books/issues/714)

**Outcome:** PIN unlock/switch is integrated in POS's existing cashier workspace.

- [ ] P9-01 Integrate with #685 rather than redesign checkout.
- [ ] P9-02 Display current cashier/register/shift state.
- [ ] P9-03 End/lock prior identity before authenticating next.
- [ ] P9-04 Preserve or safely park cart/pending state; do not create attribution ambiguity.
- [ ] P9-05 Add EN/AR, RTL, keyboard/scanner and touch/tablet verification.
**Gate P9:** cashier switch and attribution e2e tests pass.

### P10 — Security, Sync and release hardening · [#715](https://github.com/avuny/books/issues/715)

**Outcome:** prove lifecycle, cross-tenant, audit, abuse and release behavior.

- [ ] P10-01 Test cross-org usernames, roles, PINs and independent deactivation.
- [ ] P10-02 Test session effects of account/org/member/role/PIN/terminal revocation.
- [ ] P10-03 Test generic Sync capture/replay and prevent any unapproved POS offline flow.
- [ ] P10-04 Review logs/audit for secret redaction and rate-limit observability.
- [ ] P10-05 Complete production-like migration, concurrency, e2e and platform regression.
- [ ] P10-06 Synchronize module docs, TODOs, tracker and release runbook.
**Gate P10:** all acceptance tests pass; no production release without Khaled's explicit approval.

## 5. Rollout and migration gates

1. P0 documents schema/session/KDF/terminal choices before any migration.
2. P1 role policy ships before the invitation path relies on role provisioning.
3. P2 adds username to the existing invitation/member lifecycle without changing global identity.
4. P3/P4 add credential and scoped-session foundations with backward-compatible global auth.
5. P5/P6 enable PIN authentication only after trusted terminal and POS business authorization are available.
6. P7 adds org login as an independent entry point.
7. P8/P9 expose the flows in existing member/POS experiences.
8. P10 validates revocation, replay, monitoring and production readiness.

No production database change or release is authorized by this planning baseline.
