# PROGRESS — Organization Staff Accounts & POS Cashier Authentication

| | |
|---|---|
| Spec | [SPEC.md](./SPEC.md) v1.0 · 2026-12-04 |
| Plan | [IMPLEMENTATION-PLAN.md](./IMPLEMENTATION-PLAN.md) |
| Tests | [TEST-PLAN.md](./TEST-PLAN.md) |
| Architecture | [ORGANIZATION-STAFF-AUTH](../../architecture/ORGANIZATION-STAFF-AUTH.md) |
| Last updated | 2026-12-24 |
| Status | P1 (#706) and P3 (#708) merged and closed; no phase in flight as of 2026-12-24 |
| Current phase | None in flight as of 2026-12-24; the next phase is not named here (allocation is Khaled's) |
| Implementation tasks done | 2 / 10 |
| Gates passed | 0 / 11 |

## Delivery tracking

- Overall initiative: [#703](https://github.com/avuny/books/issues/703)
- Documentation PR task: [#704](https://github.com/avuny/books/issues/704) · closed 2026-12-08 · docs PR [#717](https://github.com/avuny/books/pull/717) merged 2026-12-04

| Phase | Issue | Status | Hard prerequisite / coordination |
|---|---:|---|---|
| P0 — architecture/security decisions | [#705](https://github.com/avuny/books/issues/705) | Not started | Staff-auth scope; coordinate with POS #681 |
| P1 — shared role-grant policy | [#706](https://github.com/avuny/books/issues/706) | Merged — PR [#2101](https://github.com/avuny/books/pull/2101); issue closed 2026-12-24 | P0; POS permission contract #682 |
| P2 — invitation username | [#707](https://github.com/avuny/books/issues/707) | Not started | P1; P0 username policy |
| P3 — PIN credential lifecycle | [#708](https://github.com/avuny/books/issues/708) | Merged — issue closed 2026-12-10 | P0 KDF/lockout decision (docs/memory/decisions.md) |
| P4 — session scope enforcement | [#709](https://github.com/avuny/books/issues/709) | Not started | P0 session decision; POS #682/#683 |
| P5 — trusted terminal binding | [#710](https://github.com/avuny/books/issues/710) | Not started | POS register #683; coordinate #684 |
| P6 — POS PIN authentication | [#711](https://github.com/avuny/books/issues/711) | Not started | P3/P4/P5; POS #682/#683 |
| P7 — organization username/password | [#712](https://github.com/avuny/books/issues/712) | Not started | P2/P4 |
| P8 — staff credential UI | [#713](https://github.com/avuny/books/issues/713) | Not started | P1/P2/P3 |
| P9 — POS unlock/switch UI | [#714](https://github.com/avuny/books/issues/714) | Not started | P5/P6; POS #683/#684/#685 |
| P10 — security/sync/release | [#715](https://github.com/avuny/books/issues/715) | Not started | P1–P9; POS #688 |

#705 is assigned to avuny-agent-001 by the owner's comment of 2026-12-07 (7482290128). #707 and the later slices are unassigned. Khaled owns allocation and priority. Do not infer bot ownership from area labels.

## How to resume

1. Read root and relevant package/app AGENTS.md files, #703 and the owning task issue.
2. Read architecture/ORGANIZATION-STAFF-AUTH.md, then the relevant SPEC section and phase in IMPLEMENTATION-PLAN.md.
3. Read this file and continue at Next action.
4. Check #479 (Fleet Sync), #117 (Bot Sync), active PRs and current dev code.
5. Update the issue checklist and this PROGRESS in the same PR; record exact changed paths, commands/results, decisions, blockers and next action.
6. Mark a task Done only after its PR is merged and acceptance evidence exists.

Legend: [ ] todo · [~] in progress · [x] done · [!] blocked · [-] not applicable (explain).

## Next action

> **No phase in flight as of 2026-12-24.** P3 (#708) is merged and closed, so the action this file used to carry is spent. The next phase is not named here: allocation and priority are Khaled's, and naming a phase in this file would be a decision this file does not own.

## Verified current state

| Area | State | Evidence |
|---|---|---|
| Global identity/password | Implemented foundation | packages/db/src/schema/user/users.ts, user-identifiers.ts; apps/server/src/api/modules/auth/shell/auth.service.ts |
| Global sessions | Implemented, global scope only | packages/db/src/schema/user/sessions.ts; Auth session repo/middleware |
| Organization membership | Implemented | packages/db/src/schema/organization/organizations.ts; Organization User service |
| Org username | Implemented on membership, not selected in invitation | organization_users.username; addMember({ username? }); invitation accept omits it |
| Invitations | Implemented | organization_invitations; Organization Invitation service/SPEC |
| Role assignment | Unified by P1 | One role-grant policy on the roles route and the invitation path (PR #2101, merged 2026-12-24); this row described the pre-P1 baseline |
| App Modes | Foundation exists | packages/contracts/src/modes/; App Modes SPEC: navigation access is not business authorization |
| POS sale | Existing canonical orchestration | apps/server/src/api/modules/pos-sale/pos-sale.engine.ts, pos-sale.service.ts |
| POS register/shift | Planned, not in current POS schema/service baseline | POS tracker #656; issues #681–#685 |
| PIN credential/auth | Not found in audited paths | No membership PIN record or PIN sign-in endpoint identified |
| Org-context username/password login | Documented intention, not implemented in inspected Auth flow | Organization schema comment vs global-only Auth service |
| POS offline | Not current V1 behavior | POS PROGRESS/P7 is online-only; generic Sync remains separate |

This matrix describes the inspected baseline, not completion state for the new initiative.

## Status board

| Phase | Outcome | Gate | Status |
|---|---|---|---|
| Documentation | Publish planning baseline | Review/merge docs PR #717 | [x] [#704](https://github.com/avuny/books/issues/704) closed 2026-12-08 · [#717](https://github.com/avuny/books/pull/717) merged 2026-12-04 |
| P0 | Architecture/security decisions | Owner decisions recorded | [ ] #705 |
| P1 | Shared role-grant policy | Unit + route integration regression | [x] #706 · PR #2101 merged 2026-12-24 |
| P2 | Invitation username | New/existing/reactivated member acceptance tests | [ ] #707 |
| P3 | PIN credentials | KDF, lockout, tenant and DB tests | [x] #708 closed 2026-12-10 |
| P4 | Scoped sessions | Global/org/POS route isolation | [ ] #709 |
| P5 | Trusted terminal | Register binding and revoke tests | [ ] #710 |
| P6 | POS PIN auth | PIN→POS-only session and attribution tests | [ ] #711 |
| P7 | Org sign-in | Org context/global password/multi-org tests | [ ] #712 |
| P8 | Staff UI | Invite/enroll/reset/revoke e2e and locale tests | [ ] #713 |
| P9 | POS UI integration | Switcher/attribution/pending-state e2e | [ ] #714 |
| P10 | Hardening | Full security/sync/release test matrix | [ ] #715 |

## Owner decision log

| ID | Decision | Recommendation | Status |
|---|---|---|---|
| SAUTH-D1 | Session storage model | Reuse global session lifecycle with immutable server-owned scope; choose row extension vs context record after P0 | Open |
| SAUTH-D2 | Terminal/register relation | POS owns register; Auth consumes a POS-owned trusted-terminal validation port | Open |
| SAUTH-D3 | PIN hashing/runtime | Select KDF only after Worker runtime/CPU and pepper validation | Open |
| SAUTH-D4 | Rate-limit state | Durable membership + terminal + abuse-source controls | Open |
| SAUTH-D5 | Pending username conflict | Serialized reservation or acceptance-time validation with explicit recovery; no silent fallback | Open |
| SAUTH-D6 | Role-grant revalidation | Define check at invitation creation and/or acceptance, including inviter privilege changes | Open |
| SAUTH-D7 | Offline POS | Keep current online-only policy until separate protocol approval | Open |
| SAUTH-D8 | PIN eligibility | Role-derived vs explicit invitation/member opt-in; never grants POS business rights | Open |

## Deviations

None. Any change to source ownership, auth context, offline scope or role policy must be recorded here and in the ADR/SPEC before implementation proceeds.

## Verification log

| Date | Scope | Evidence | Result |
|---|---|---|---|
| 2026-12-04 | Existing identity/membership | Read current schema and Organization User service on dev | Global user + org membership architecture confirmed |
| 2026-12-04 | Invitations/roles | Read invitation service, RoleService.setMemberRoles, assignRole helper and role route | Username propagation missing; grant authorization differs between paths |
| 2026-12-04 | Auth sessions | Read global auth service, sessions schema, auth repository and requireAuth middleware | Existing session is global; scoped org/POS context absent |
| 2026-12-04 | POS/Sync | Read POS SPEC/PROGRESS/PLAN, pos-sale service/engine and Sync promotion/SPEC | Existing quick-sale is canonical; POS release currently online-only |
| 2026-12-04 | GitHub backlog | Searched related staff/PIN issues, open PRs and POS tracker/issues | No separate staff PIN issue found; POS issues #656 and #681–#688 retained as dependencies |
| 2026-12-04 | Documentation | Authored architecture, ADR, SPEC, plan, progress and test plan | Documentation baseline only; no code/schema/migration/CI change |
| 2026-12-08 | P3 (#708) implementation | Contracts (`packages/contracts/src/organization-user/`), DB schema + migration `0107_pos_pin_credentials.sql` (with per-credential `pin_iterations`), WebCrypto PBKDF2-SHA256 hasher (600k iter on enroll/change, stored `pin_iterations` on verify, 16B salt, >=32B pepper), durable lockout/org-throttle, service + 7 Hono routes, unit & integration tests | `pnpm --filter @avuny/db db:audit-schema` (0 drift), contracts tests (7/7 organization-user), organization-user/role/invitation unit tests (144 tests) passed; `test:int` deferred to CI (no local Docker daemon) |
| 2026-12-24 | Status correction | Read live issue state for #704–#715 and PRs #717, #2101, #2102; cross-checked #703's tracker | P1 (#706) and P3 (#708) are merged and closed, #704 closed and #717 merged, and #705 carries the owner's 2026-12-07 assignment. No code, schema or CI change; the `Gates passed 0 / 11` count is deliberately left as it was, because the eleven gates are enumerated in IMPLEMENTATION-PLAN.md and this pass did not re-audit each one |
