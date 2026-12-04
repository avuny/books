# Organization Staff Accounts & POS Cashier Authentication — Product and Technical Specification

| | |
|---|---|
| Version | 1.0 |
| Date | 2026-12-04 |
| Status | Proposed implementation baseline; owner decisions open |
| Platforms | Web, mobile and POS, with independent readiness/release gates |
| Initiative | [#703](https://github.com/avuny/books/issues/703) |
| Architecture | [ORGANIZATION-STAFF-AUTH](../../architecture/ORGANIZATION-STAFF-AUTH.md) |
| ADR | [0002](../../adr/0002-organization-staff-pos-auth.md) |

## 0. Agent reading order and authority

Read root AGENTS.md, the relevant package/app AGENTS.md files, the architecture audit and ADR, then this SPEC and the current phase in IMPLEMENTATION-PLAN.md. Use PROGRESS.md for the first next action and TEST-PLAN.md for required evidence.

This is a cross-module initiative specification. It does not replace the source-of-truth specifications for Organization User, Organization Invitation, Role, Auth, App Modes, POS or Sync. The owning module remains responsible for its schema, contract, service, route, tests and TODO file. Resolve contradictions through an issue/ADR before implementation.

## 1. Executive summary

### 1.1 Problem

Avuny organizations need to onboard employees with the access required for their jobs. A cashier should be able to use POS without receiving unrelated ERP access, and should be able to identify themselves quickly on a shared terminal. The same person may work in multiple organizations and have different responsibilities in each.

### 1.2 Solution

Extend the existing architecture to support:
- staff onboarding through the existing organization invitation flow;
- an organization-specific username chosen by the administrator;
- roles and App Mode access scoped to the resulting membership;
- an independent POS PIN credential for each eligible membership;
- global, organization-bound and POS-only authentication contexts;
- a trusted POS terminal context that consumes POS-owned register/device state;
- secure deactivation, reset, revocation, cashier switching and audit;
- server-authenticated cashier attribution.

### 1.3 Governing principle

**One global person, many organization memberships, role and credential separation by membership, and session scope enforced by the server.**

## 2. Goals and non-goals

### 2.1 Goals

- G1: Invite an existing registered Avuny user without creating a duplicate global identity.
- G2: Choose an organization username during staff invitation and apply it on membership acceptance.
- G3: Reuse managed membership and membership-based roles.
- G4: Enforce the same role-grant/escalation policy for regular assignment and invitation paths.
- G5: Give a POS cashier only the workspace visibility and business permissions explicitly granted to the membership.
- G6: Preserve normal global identifier/password sign-in and multi-organization switching.
- G7: Support organization username plus the existing global password in a trusted organization context.
- G8: Provide a personal POS PIN scoped to one organization membership.
- G9: Restrict PIN authentication to a trusted POS terminal and a POS-only session.
- G10: Support member deactivation/reactivation, PIN reset/revoke, terminal revoke and safe cashier switching.
- G11: Attribute POS operations to the server-authenticated membership.
- G12: Preserve generic Sync/outbox guarantees and current POS online-only constraints unless a separate offline protocol is approved.

### 2.2 Non-goals for V1

- A new global user table or second identity provider.
- A new cashier membership type.
- A separate password per membership.
- Creating a global username from the organization's username.
- Direct creation of an unverified global user account.
- A new member directory or invitation service.
- A new POS sale, register, shift, payment, stock or GL engine.
- Permission to access all Sales/Inventory/Accounting APIs merely because the user has POS mode.
- POS offline PIN authentication or offline tender/capture without a separately approved protocol.
- HR employee numbering, payroll or employment lifecycle; a printed employee code may be a later HR concept.

## 3. Domain model and invariants

### 3.1 Global user

The existing users row is the platform identity. Its password hash and status are global. Email/phone/global username remain in user_identifiers.

A global user suspension applies to every organization and authentication context.

### 3.2 Organization membership

The existing organization_users row is the employee's membership in one organization.

| Existing field | Meaning |
|---|---|
| id | Internal membership UUID |
| org_id | Organization |
| user_id | Global user |
| type | owner, managed or portal |
| username | Unique organization username |
| is_active | Membership activity state |
| last_accessed_at | Existing organization-switcher ordering |

A person can have different usernames, roles and PINs in different organizations. The membership UUID is not a login secret or human-facing staff ID.

**R1.** Staff members are managed memberships. Do not add a cashier member type.

**R2.** Organization username is normalized and unique inside its organization, using the existing rules and database uniqueness guard.

**R3.** Membership deactivation preserves the row and affects only that organization.

### 3.3 Roles and App Modes

Role assignments remain attached to organization_users, not to the global person. A member can hold multiple roles; deny continues to override allow.

A POS Cashier role/template may be introduced only after POS's canonical business resource/actions exist and the POS owner issue [#682](https://github.com/avuny/books/issues/682) defines their narrow authority. Do not invent missing resources/actions in this initiative.

App Mode access controls workspace discovery/navigation. The available mode list is resolved against the active organization's entitlement snapshot and the selected membership's effective access. For POS, access:mode scoped to pos makes the mode available; it does not authorize sales, payments, register, shift, returns or other business operations. A POS-only member sees only that available workspace and may be routed directly into it when it is the only available mode. Product entitlement, membership status, resource permissions and branch/register/shift scope are independent server checks.

## 4. Staff onboarding

### 4.1 Invitation-first flow

1. An authorized organization administrator opens the existing Organization Members/Invitations interface.
2. The administrator enters the employee's verified email or phone and chooses an organization username.
3. The administrator selects an organization role and may optionally mark the membership eligible to enroll a POS PIN; the UI displays relevant App Mode access without presenting mode access as a business permission.
4. The server validates invitation-create permission, verified-identity resolution, active membership conflicts, plan limits, username policy, optional PIN eligibility policy and authority to grant the selected role.
5. Avuny creates an invitation through the existing invitation module and sends it using the existing notifier.
6. The invitee signs in or registers through the existing global account flow and accepts the invitation.
7. The invitation acceptance path creates or reactivates the managed membership using the selected username.
8. The invited role is assigned only through the shared authorization policy and consistent transaction/recovery behavior.
9. The member can enroll a POS PIN only when the membership has explicit eligibility under the P0-approved rule and all organization/role/terminal prerequisites are met.

### 4.2 Identity matching

If the verified email/phone belongs to an existing global account, use that user_id. Never create a second account. If no account exists, preserve the existing sign-up and verified invitation-acceptance process.

### 4.3 Existing memberships

An active membership cannot be duplicated. Existing members receive role changes through the authorized role-management workflow. An inactive membership follows the existing reactivation and member-limit process. New staff onboarding must not bypass member limits.

### 4.4 Username conflict policy

Invitation username persistence/reservation is an explicit P0 decision. A pre-check alone is not race-safe. The membership unique index is the final guard. If a selected username is unavailable at acceptance, do not silently replace it with user_<id>; preserve the pending invitation and provide the agreed administrator recovery process.

Direct-add of an already registered user without invitation is not part of V1 unless Khaled separately approves it and it reuses the same identity, role and limit policies.

## 5. Role-grant authorization

**R4.** The regular member-role endpoint and invitation role path must use one shared authorization policy.

The policy must preserve:
- route-level assign:role permission;
- active managed target membership;
- organization-scoped role lookup;
- existing owner behavior;
- non-owner self-role-change restriction;
- the existing grantsAll escalation guard;
- deny-wins and multi-role semantics;
- permission-cache invalidation and audit after successful persistence.

Invitation creation must not infer role-grant authority from permission to create an invitation. The P0 decision defines when inviter authority is revalidated (creation, acceptance or both) and how to recover if the inviter loses authority before acceptance. The internal unchecked assignRole path must not remain an authorization bypass.

## 6. Authentication experiences

### 6.1 Global account sign-in

Use the existing global identifier/password flow. After authentication, load active memberships and preserve the organization switcher. When an organization is selected, resolve its active membership, roles, entitlements and available App Modes.

Normal global sign-in must remain compatible with existing web/mobile session and refresh behavior.

### 6.2 Organization username/password sign-in

Input:
- organization context resolved from a trusted subdomain/host or equivalent server-validated context;
- organization username;
- the user's existing global password.

Server flow:
1. Resolve and validate the organization before username lookup.
2. Find the membership by (org_id, normalized username).
3. Require an active managed membership and active global user/organization.
4. Verify the supplied password against the linked global users.password_hash using the existing authentication password verifier/rehash policy.
5. Create an organization-bound session context.
6. Resolve the member's current permissions/entitlements and open the available workspace.

**R5.** The organization username is never looked up globally. The password is never duplicated on the membership. The session cannot silently switch to another organization.

### 6.3 POS cashier PIN sign-in

Input:
- an already trusted terminal/register context;
- organization username (or an approved staff identifier);
- membership-specific PIN.

Server flow:
1. Authenticate/resolve the terminal in its organization and approved POS context.
2. Resolve the username within that organization only.
3. Verify the membership's PIN credential with durable abuse controls.
4. Verify global account, organization and membership status.
5. Verify POS entitlement, POS mode availability where required, exact POS resource permissions and register/branch/shift scope.
6. Establish a POS-only scoped session bound to the member, org and terminal/register.
7. Attribute all subsequent operations to the session's server-derived member identity.

**R6.** A PIN never creates a general Avuny session. Authentication responses must not reveal whether a username exists or a PIN is enrolled.

## 7. PIN credential lifecycle

### 7.1 Ownership and storage

A PIN belongs to one membership. A user in Shop A may have a different PIN from their Shop B membership.

The proposed credential record (candidate name: organization_user_pos_credentials) is one-per-membership and includes:
- org_id and org_user_id with same-org composite integrity;
- one-way pin_hash;
- enrolled/updated/revoked timestamps;
- actor/audit references;
- durable lockout/rate-limit state or a reference to its authoritative storage.

Names and final columns are subject to P0 schema preflight. PIN enrollment eligibility is a separate policy/state decision and may be role-derived or stored as a membership opt-in; it is not a grant of POS business access. The credential hash is never returned to a client or included in audit metadata.

### 7.2 Hashing and abuse controls

- Use a low-entropy-secret-appropriate KDF and separately protected server-side pepper.
- Verify the KDF and its cost in the Cloudflare Worker runtime before selecting the algorithm.
- Never store plaintext PIN or use a plain fast hash as the PIN verifier.
- Enforce configurable PIN length and online attempt throttling.
- Persist counters across Worker isolates/restarts and apply organization-level abuse protection.
- Use generic authentication errors and avoid timing/account-enumeration differences where practical.
- Do not log PIN, hash, pepper, token or terminal secret.

### 7.3 Enrollment, reset and revoke

A member enrolls or changes their PIN through an authenticated eligible membership. An administrator can reset/revoke only with appropriate permissions; reset requires fresh enrollment. The administrator cannot retrieve the previous PIN.

**R7.** Only eligible memberships may enroll a PIN. Reset/revoke makes the previous PIN unusable immediately and invalidates/rejects active POS cashier sessions. PIN reset remains separate from global password reset.

## 8. Session and terminal security

### 8.1 Session purpose

The server must persist and enforce one of:
- global — existing multi-organization session;
- organization — bound to one org and membership;
- pos — bound to one org, membership and trusted terminal/register context.

The final representation (session-row extension or companion context record) is open pending P0. The context is immutable for the session lifetime. Refresh cannot broaden it. Client body/header/claims cannot change it.

### 8.2 POS-only route enforcement

A POS session can access only the explicit POS route allowlist and required read/support operations. It cannot access organization switching, general profile/password management, organization administration, accounting or unrelated ERP APIs.

Every protected request revalidates session status, global account, organization, membership and terminal status. Existing RBAC and entitlements continue to govern the business action.

### 8.3 Terminal lifecycle

The POS module owns register and shift state. Trusted terminal enrollment/revocation must be POS-owned (or explicitly exposed through a POS-owned terminal contract) and Auth may consume only the minimal validation capability.

A terminal being trusted does not grant the cashier any membership or role. Terminal revocation blocks new unlock and rejects its active POS sessions.

**R8.** The session cannot cross organization, member, terminal or purpose boundaries.

## 9. Member lifecycle and effective access

| Event | Expected effect |
|---|---|
| Membership deactivated | Deny new organization/POS sign-in; reject existing scoped requests; preserve global account and other memberships |
| Membership reactivated | Restore membership only after member-limit checks; PIN re-enrollment follows explicit revocation policy |
| Global account suspended | Block every authentication context and organization |
| Organization suspended/closed | Block scoped access for that organization |
| POS role or permission removed | Deny the next POS operation; active session must not retain stale grants |
| POS mode access removed | Hide/unavailable mode; business endpoints still independently require permissions |
| PIN reset/revoked | Invalidate credential and existing POS sessions; require new enrollment |
| Terminal revoked | Deny new unlocks and active terminal-bound sessions |
| Cashier switch | End/lock prior cashier session before issuing next; preserve or safely park transaction state |

**R9.** No membership or credential action in one organization may change another organization's membership, username, role or PIN.

## 10. POS transaction attribution and synchronization

Reuse the current POS sale orchestration, POS register/shift roadmap and existing Sales/Inventory/Payment/Accounting source services. Do not add a second sale or ledger.

For online POS:
- the server derives cashier membership from the POS session;
- client-supplied cashier/member/user identifiers are ignored or rejected;
- each operation checks current membership, POS permission, entitlement and register/branch/shift scope;
- cashier identity is preserved in the source transaction/audit records.

The current POS plan specifies online-only operation. Generic Sync supports capture/replay for its defined flows, but no existing evidence proves offline POS PIN or offline POS tender support.

**R10.** Preserve generic Sync outbox/capture/replay behavior and do not delete pending work on mode or cashier switching. POS offline unlock/capture remains out of scope until a separate device-bound credential, expiry, revocation, local permission snapshot, replay validation and recovery protocol is approved and tested.

## 11. Suggested API capabilities

Exact paths and names follow existing Hono/OpenAPI conventions and must be finalized in each owning module.

| Capability | Owner | Purpose |
|---|---|---|
| Create invitation with org username | Organization Invitation | Select membership username and role |
| Accept invitation | Organization Invitation + Organization User | Create/reactivate member with selected username |
| Shared role grant validation | Role | Same escalation policy for all role assignment paths |
| Enroll/change own PIN | Organization User/Auth boundary, as approved | Set membership credential |
| Admin reset/revoke PIN | Organization User/Auth boundary, as approved | Revoke and require re-enrollment |
| Organization-context sign-in | Auth | Org username + global password |
| POS terminal enrollment/revoke | POS | Establish/revoke trusted device/register context |
| POS cashier PIN sign-in | Auth/POS public port | Authenticate staff in terminal organization and issue POS-only session |
| End/lock/switch cashier session | Auth/POS | End prior scoped identity safely |

Do not create a second member API. Every request/response schema and user-facing error must be defined in shared contracts and localized in English and Arabic.

## 12. Audit events

Use the existing Activity Log / audit infrastructure. Candidate domain events (exact registry names to be approved in the owning contracts module):

- organization user invited/accepted with selected username;
- organization username changed;
- organization member roles changed;
- membership deactivated/reactivated;
- POS PIN enrolled/changed/reset/revoked;
- terminal enrolled/rotated/revoked;
- cashier sign-in success/failure;
- cashier session ended/locked/switched.

Audit metadata identifies org, actor, target membership and terminal/register where relevant. It never contains PINs, password, hashes, tokens, pepper or device secrets. Failed sign-ins use privacy-preserving identifiers as already required by Auth audit design.

## 13. Error scenarios

Provide explicit localized errors for username already taken, invitation conflict, member not found, inactive membership, inactive organization, suspended global account, PIN not eligible, PIN not enrolled, invalid PIN, temporarily locked PIN, unavailable POS entitlement, missing POS mode access, missing POS business permission, unregistered/revoked terminal, wrong organization/register context, expired/revoked session, wrong session purpose, unauthorized role grant and managed-member limit reached.

Unauthenticated PIN/username lookup responses must not disclose whether a person, membership, credential or invitation exists. Use generic credential failures while retaining privacy-safe security audit details.

## 14. Acceptance criteria

- **AC-01 Identity reuse:** existing verified Avuny user joins another organization using the same global user ID; no duplicate user is created.
- **AC-02 Membership identity:** each organization membership may have a different username; username uniqueness is org-scoped and race-safe.
- **AC-03 Invitation acceptance:** selected username is persisted and applied for new/reactivated membership; conflict recovery never silently generates a fallback.
- **AC-04 Role safety:** invitation and normal assignment use the same assign:role and escalation policy; no raw helper bypass remains.
- **AC-05 POS role boundary:** POS mode access does not imply sale/payment permissions; POS role only grants existing required POS actions, with explicit deny semantics.
- **AC-06 Global sign-in compatibility:** normal global sign-in, session refresh and organization switcher continue working.
- **AC-07 Organization login:** org context is resolved server-side; org username resolves only in that org; the linked global password is verified; resulting session is org-bound.
- **AC-08 PIN lifecycle:** only an eligible membership may enroll; PIN is membership-scoped, appropriately hashed, rate-limited, auditable, resettable and revocable; old PIN cannot be retrieved. Eligibility never grants POS business permissions.
- **AC-09 Trusted terminal:** only a valid trusted POS terminal in the correct org/register context can initiate cashier PIN sign-in.
- **AC-10 POS-only session:** a PIN session is server-enforced and limited to POS; it cannot call global/admin/unrelated ERP endpoints or switch organizations.
- **AC-11 Server-derived cashier:** transaction attribution comes from authenticated session, never client-selected member ID.
- **AC-12 Lifecycle revocation:** membership deactivation, global suspension, org suspension, role revocation, PIN reset and terminal revocation block affected sessions without changing other org memberships.
- **AC-13 Safe cashier switching:** previous cashier session is ended/locked before new identity; carts/pending outbox state are preserved or parked per POS owner decision.
- **AC-14 Sync integrity:** generic Sync replay remains server-authorized; POS offline support is not silently enabled or assumed.
- **AC-15 Full verification:** unit, DB, route, tenant-isolation, security, EN/AR, RTL, e2e and supported-platform tests pass; docs and issue statuses are synchronized with merged PR evidence.

## 15. Definition of Done

The initiative is complete only when all ACs above are evidenced, each phase issue is merged and closed under the repository protocol, and:
- existing global auth and multi-org behavior remain compatible;
- org login and POS PIN context boundaries are enforced server-side;
- role and invitation privilege escalation paths are consistent;
- membership-specific credentials are secure and independently revocable;
- terminal/register integration uses POS-owned contracts;
- POS operations are attributed to the authenticated cashier;
- generic Sync remains safe and offline POS is either explicitly excluded or separately approved and delivered;
- affected module SPEC/PLAN/PROGRESS/TEST-PLAN and package TODO files reflect actual behavior;
- required CI and visual/locale verification are recorded;
- production release remains subject to Khaled's explicit approval.
