# Organization Staff Accounts & POS Cashier Authentication — Architecture and Repository Audit

| | |
|---|---|
| Status | Proposed architecture baseline; owner decisions remain open |
| Audited branch | dev |
| Audit date | 2026-12-04 |
| Initiative tracker | [#703](https://github.com/avuny/books/issues/703) |
| Scope | Cross-module identity, membership, authorization and POS authentication |

## 1. Purpose and governing model

This architecture extends Avuny's existing global identity and organization membership model. It does not introduce a cashier identity system.

**One person has one global Avuny user. Each organization has its own membership for that person. Organization usernames, roles and POS credentials belong to that membership. The server-authenticated session context determines which organization and workspace the person may enter; existing entitlements and resource permissions determine what the person may do.**

The architecture has five distinct concerns:

1. **Identity** — the global person and global password.
2. **Membership** — that person's relationship with one organization, including organization username and active status.
3. **Authorization** — roles and effective resource/action permissions assigned to that membership.
4. **Authentication context** — global, organization-bound or POS-only session purpose.
5. **Terminal trust** — a POS installation/device authorized for an organization and the POS register lifecycle.

These concerns must remain separate. App Mode visibility is not a transaction permission, terminal trust is not cashier identity, and a POS PIN is not a global password.

## 2. Verified repository baseline

The following findings were verified against the current dev branch on 2026-12-04. They are planning evidence, not a claim that the feature has been implemented.

| Concern | Verified source | Existing behavior | Gap for this initiative |
|---|---|---|---|
| Global identity | packages/db/src/schema/user/users.ts | One global user row; global password hash and global account status | No staff-specific duplicate identity is needed |
| Global identifiers | packages/db/src/schema/user/user-identifiers.ts | Email, phone and global username are global identifiers with global uniqueness | Must not reuse the global username namespace for org usernames |
| Global sessions | packages/db/src/schema/user/sessions.ts | User/device/platform, refresh-token hashes, expiry and revocation | No organization, membership, purpose or terminal scope |
| Authentication | apps/server/src/api/modules/auth/shell/auth.service.ts | Global identifier lookup and global password verification; JWT identifies user and session | No organization username sign-in or POS PIN flow |
| Auth middleware | apps/server/src/api/modules/auth/shell/require-auth.middleware.ts and auth.repo.ts | Loads active session and active global user for each authenticated request | No scoped-session route policy |
| Membership | packages/db/src/schema/organization/organizations.ts | organization_users has owner, managed, portal; one membership per user/org; username unique per org; active flag | Existing data model already supports staff membership |
| Membership service | apps/server/src/api/modules/organization-user/ | Username update, status deactivate/reactivate, plan limits, add/reactivate member | addMember supports an optional username; invitation acceptance does not supply one |
| Invitations | apps/server/src/api/modules/organization-invitation/ | Verified identifier matching, role selection, seven-day token, resend/revoke/decline | Invitation record has no username field; acceptance generates a fallback username |
| Roles | apps/server/src/api/modules/role/role.service.ts | Member role replacement runs route authorization and a grantsAll escalation guard | Public assignRole helper writes a role directly without the same guard |
| Invitation role path | apps/server/src/api/modules/organization-invitation/organization-invitation.service.ts | Invitation creation checks invitation-create permission and role existence; acceptance calls assignRole | Role-grant authority is not consistently enforced across both paths |
| App Modes | packages/contracts/src/modes/ and docs/modules/app-modes/ | Mode access is a virtual navigation permission; resource permissions and product entitlements remain separate | POS mode visibility must not be treated as cashier transaction authorization |
| POS | apps/server/src/api/modules/pos-sale/ and docs/modules/pos/ | Existing idempotent/resumable quick-sale orchestration is canonical | POS register/shift/cashier UI work remains in POS tracker; current POS release is online-only |
| Sync | apps/server/src/api/modules/sync/ and docs/modules/mobile/OFFLINE-SYNC-PLAN.md | Generic sync capture/promotion lifecycle exists for supported captured entities | It is not evidence of an offline POS PIN or POS tender protocol |

### 2.1 Existing membership schema is sufficient for staff identity

The database defines only three membership types:

- owner — implicit organization owner.
- managed — organization-managed members and employees; receives roles.
- portal — restricted external access; not a managed-role employee.

A cashier, accountant or warehouse operator is therefore a **responsibility represented by one or more roles**, not a membership type. Do not add cashier to org_member_type.

The unique indexes on (org_id, user_id) and (org_id, username) already support one membership per person in each organization and different usernames for the same person in different organizations.

The membership UUID is internal. Staff should identify themselves with the organization username; a human-readable employee code is a separate future HR concept, not a substitute for the membership UUID.

### 2.2 Verified invitation/role inconsistency

The current regular role-assignment route requires assign:role and delegates to RoleService.setMemberRoles. That service resolves the actor and rejects unauthorized privilege escalation using the actor's effective grants.

The invitation path differs:

- Invitation creation checks create:organization-invitation and verifies that the selected role exists, but does not run the regular role-grant authorization policy.
- Invitation acceptance invokes roleService.assignRole.
- The current assignRole helper directly calls the role repository and invalidates the target member's permission cache; it does not run the same escalation policy.

This is a verified policy inconsistency and must be fixed before staff provisioning relies on invitation-based role grants. The shared policy must preserve owner semantics, active managed-member constraints, self-change restrictions, deny-wins evaluation, and grantsAll behavior.

## 3. Domain ownership map

| Capability | Source-of-truth owner | Initiative may do | Initiative must not do |
|---|---|---|---|
| Global person/password | User + Auth modules | Add context-aware auth entry points that reuse the global identity/password | Create a second user table or membership password |
| Membership/username/status | Organization User module | Extend member onboarding/credential lifecycle through its public service | Duplicate membership API or hard-delete offboarded members |
| Invitation | Organization Invitation module | Add optional organization username and safe role provisioning | Build a second invitation workflow |
| Roles and permission evaluation | Role module + contracts registry | Extract shared role-grant policy; assign appropriate existing/approved role | Create a parallel permission resolver or invent resource actions |
| Product access | Entitlement snapshot / feature gate | Require current POS entitlement as part of authorization | Treat a UI mode or role as a substitute for plan entitlement |
| Mode discovery | App Modes | Use access:mode for workspace visibility | Authorize sale/payment APIs from the active mode |
| Register and shift | POS module | Consume the POS-owned register/shift/terminal contracts | Create a second POS register, shift, sale or drawer ledger |
| Sales transaction | POS + Sales modules | Bind cashier attribution to authenticated server context | Duplicate the quick-sale engine or write financial/stock history directly |
| Offline capture/replay | Sync module | Verify attribution/replay contract and preserve existing outbox entries | Introduce an unapproved offline PIN cache or bypass replay validation |

## 4. Target authentication experiences

| Entry experience | Credential | Session purpose | Organization scope | Expected access |
|---|---|---|---|---|
| Normal Avuny sign-in | Global email/phone/global username + global password | global | None initially; existing organization switcher remains | All active memberships selected individually; roles/entitlements resolved per organization |
| Organization-context sign-in | Resolved org context + organization username + existing global password | organization | Exactly one org and membership | The member's currently entitled and authorized destinations in that organization |
| POS cashier unlock | Trusted POS terminal context + organization username + membership PIN | pos | One org, one membership and an approved terminal/register context | Explicitly permitted POS routes and supporting operations only |

Organization-context sign-in must never create a second password. The submitted organization username resolves the membership within a trusted, already-resolved organization; password verification uses the linked global user's existing password hash.

POS PIN authentication must not create an unrestricted global session. A POS session must be distinguishable and enforceable by server middleware, not only by a client-side route guard or a token claim supplied by the client.

## 5. POS terminal and register boundary

The POS implementation plan already assigns the register master, branch assignment and register API to POS issue [#683](https://github.com/avuny/books/issues/683), with shift lifecycle in [#684](https://github.com/avuny/books/issues/684). The existing POS tracker is [#656](https://github.com/avuny/books/issues/656), and its P0/P1/P4 tasks are [#681](https://github.com/avuny/books/issues/681), [#682](https://github.com/avuny/books/issues/682) and [#685](https://github.com/avuny/books/issues/685).

A **register** is a POS-owned operational resource. A **trusted terminal** is an installation/device credential allowed to operate in a defined organization/register context. They may be represented together or separately only after coordination with the POS owner. Authentication must consume the POS module's public service/contract; it must not become a second owner of register state.

Before implementation, decide:
- whether one register is bound to one terminal or can be used by multiple trusted devices;
- whether a terminal can be moved/re-enrolled and what happens to active cashier sessions;
- whether terminal identity is a credential on the register or a separate POS-owned child aggregate;
- which register/shift state is required before a cashier can unlock.

Terminal trust does not grant any staff membership, role or business permission.

## 6. Session-context architecture

Current sessions represent a global user session and already provide expiry, refresh rotation and immediate revocation checks. Session scoping should reuse those lifecycle guarantees without broadening global-login behavior.

Two implementation shapes require a final P0 review:

1. **Extend the existing session row** with an explicit context discriminator and nullable org/member/terminal references plus database consistency checks.
2. **Add a server-owned session-context record** keyed to the existing session ID, leaving the global session schema mostly stable while middleware loads the context.

The recommended invariant is the same for either implementation: all security-relevant context is persisted server-side and immutable for the life of the session. A refresh must preserve the same scope. Request headers, request bodies and client claims must not be able to change it.

For an organization-bound session, enforce the organization and membership on every request and reject organization switching. For a POS-only session, additionally enforce a POS-purpose route allowlist, terminal/register binding, active membership, current POS entitlement, current App Mode access where required, and exact POS business permissions. Do not let a POS purpose become a generic permission grant.

The final session-table/context-record decision is open until P0 tests the current auth refresh, cookie, logout-all and middleware composition. Do not create a migration based on an unreviewed assumption.

## 7. POS PIN credential boundary

The PIN belongs to organization_users.id, not users.id. The same global user may therefore have different POS PIN credentials in different organizations.

The proposed persistence boundary is one credential record per managed membership (candidate table name: organization_user_pos_credentials) with:
- organization and membership identifiers protected by composite same-org integrity;
- a one-way PIN hash (never plaintext);
- enrollment/last-updated/revoked timestamps;
- actor and audit references for enrollment/reset/revoke;
- lockout/risk state or a pointer to a durable rate-limit mechanism.

The algorithm is not fixed in this document. Choose a low-entropy-secret KDF and separately protected server-side pepper only after verifying its availability, memory/CPU profile and deployment-secret handling in the Cloudflare Worker runtime. A plain fast hash (including plain SHA-256) is not an acceptable PIN verifier. Rate limits must survive worker restarts and scale across instances; in-memory counters alone are insufficient.

An administrator may revoke or reset to fresh enrollment, but must not retrieve the existing PIN. Successful PIN replacement/revocation must invalidate or reject existing POS cashier sessions.

## 8. Invitation username and conflict policy

The existing invitation row stores a verified contact target and role but not a requested organization username. The member creation service already accepts an optional username. The desired flow is therefore to extend the existing invitation contract/storage and pass the selected username to organizationUserService.addMember() at acceptance/reactivation.

The P0 decision must select a safe pending-username strategy:
- reserve usernames across pending invitations and memberships using an explicit serialized reservation mechanism; or
- validate on invitation creation and revalidate transactionally on acceptance, preserving the pending invitation and providing a clear administrator recovery path on collision.

A simple pre-check is not race-safe. The existing membership unique index remains the final uniqueness guard. Do not silently fall back to a generated username after an administrator selected one.

The invitation may also carry an optional POS PIN eligibility choice. P0 must decide whether eligibility is derived from the selected role/entitlement or persisted as an explicit membership opt-in. Eligibility only permits PIN enrollment; it never grants POS mode access or transaction permissions.

## 9. POS offline policy discrepancy

The provided product specification asks to preserve offline POS attribution. However, the current POS SPEC/PROGRESS and POS P7 release plan identify POS as **online-only** and explicitly defer offline tender/capture until a separately reviewed secure protocol exists. The generic Sync module supports captured transactions for its defined workflows, but that does not prove POS is currently an offline-capable workflow.

Baseline for this initiative:
- preserve the existing generic Sync capture/outbox/replay lifecycle;
- do not delete pending operations during cashier switching, locking or mode changes;
- derive online POS cashier attribution from the server-authenticated session, never a client-supplied membership ID;
- do not cache a reusable PIN or mint POS cashier sessions offline;
- do not enable offline POS sale/payment capture in V1 without a distinct owner-approved device-bound protocol, expiry/revocation model and replay authorization policy.

This discrepancy is an explicit owner decision in P0, not an undocumented change to the POS roadmap.

## 10. Security invariants

1. A global user may have multiple memberships; membership usernames/roles/PINs remain org-scoped.
2. Global suspension blocks all authentication contexts.
3. Membership deactivation blocks only that organization's membership and associated sessions/credentials.
4. Organization suspension blocks sessions for that organization.
5. The server derives cashier identity, organization and terminal from authenticated session context.
6. Every business operation still checks entitlements, resource permissions and POS branch/register/shift scope.
7. access:mode only controls mode discovery/navigation.
8. PIN hashes, raw PINs, global passwords, session tokens and terminal secrets never appear in API responses, activity metadata or logs.
9. Rate-limit/lockout state is durable and abuse-resistant.
10. Role removal, PIN reset/revoke, terminal revoke and membership deactivation affect subsequent protected operations immediately.
11. No session can broaden its purpose during refresh or switch.
12. Offline replay never treats local capture as proof of current authorization.

## 11. P0 decision register

| Decision | Recommendation for review | Status |
|---|---|---|
| Session context storage | Reuse existing session lifecycle with a server-owned immutable context; choose row extension vs companion record after auth/middleware tests | Open |
| Trusted terminal vs register | POS owns register; terminal trust is a separate security concern exposed through a POS public port | Open |
| PIN KDF/runtime | Use an appropriate low-entropy KDF plus protected pepper; prove Cloudflare Worker runtime/cost before selection | Open |
| Rate-limit persistence | Durable server-side counters across terminal, membership and abuse-source dimensions | Open |
| Pending invitation username | Transactional reservation or acceptance-time collision/recovery; no silent generated fallback | Open |
| Role authorization at acceptance | Revalidate grant authority at the agreed point; define recovery if inviter loses authority before acceptance | Open |
| POS offline support | Keep online-only for this scope; separate owner-approved protocol before any offline unlock/capture | Open |
| PIN policy | Confirm minimum/maximum length, attempt thresholds, lockout duration and member/admin reset policy | Open |
| PIN eligibility | Decide role-derived eligibility vs explicit invitation/member opt-in; keep separate from permissions | Open |

## 12. Delivery documents

- [Product and technical SPEC](../modules/organization-staff-auth/SPEC.md)
- [Implementation plan](../modules/organization-staff-auth/IMPLEMENTATION-PLAN.md)
- [PROGRESS](../modules/organization-staff-auth/PROGRESS.md)
- [TEST-PLAN](../modules/organization-staff-auth/TEST-PLAN.md)
- [ADR 0002 — Staff and POS session boundaries](../adr/0002-organization-staff-pos-auth.md)
