# ADR 0002 — Organization Staff Identity and POS Authentication Boundaries

| | |
|---|---|
| Status | Proposed — not approved |
| Date | 2026-12-04 |
| Decision owners | Khaled (product/security), owning module maintainers |
| Initiative | [#703](https://github.com/avuny/books/issues/703) |

## Context

Avuny already has a global user identity, organization-scoped memberships, role assignments, organization invitations and a global authentication/session lifecycle. POS also has an existing quick-sale engine and a separate delivery plan for registers, shifts and cashier UI.

Staff authentication must support three different entry experiences without creating a second identity system:
- normal global sign-in with an organization switcher;
- organization-context username plus the person's existing global password;
- POS cashier unlock using a personal PIN scoped to one organization membership and a trusted POS terminal.

The current global session has no organization, membership, purpose or terminal scope. The current invitation record has a role but no selected organization username. Invitation role assignment does not currently enforce the same escalation policy as regular member role assignment.

## Proposed decisions

### D1 — Preserve one global identity

Reuse users and user_identifiers as the source of a person's platform identity and password. Reuse organization_users as the organization's staff/member relationship.

Do not create another user table or a cashier membership type. A cashier is a managed membership assigned a POS role.

### D2 — Keep organization-specific staff data on membership

The organization username, assigned roles, active state and POS PIN credential belong to the organization membership. The same global user may therefore use different usernames and separate PINs in different organizations.

### D3 — Make role-grant policy shared

The regular role-assignment path and invitation role path must call the same authorization policy, including the existing owner and grantsAll escalation semantics. Invitation acceptance must not use an unchecked internal helper.

### D4 — Keep global password global

Organization username/password sign-in resolves the membership within a server-resolved organization, then verifies the linked global user's existing password hash. It does not create or store a membership-specific password.

### D5 — Make session purpose a server-enforced boundary

A POS PIN must never produce a general global application session. Organization-bound and POS-only session context must be persisted server-side, immutable for the session lifetime and checked by middleware on protected requests.

**Implementation choice remains open:** extend the existing session row or attach a separate server-owned context record to it. P0 must test refresh, cookie, revocation and middleware composition before choosing a schema.

### D6 — Keep terminal trust separate from cashier identity

POS owns the register, shift and checkout lifecycle. Auth consumes a narrow POS-owned terminal/register validation contract. It must not add a competing register aggregate.

Whether terminal identity is embedded in the POS register or stored as a POS-owned device child is an owner decision.

### D8 — Separate PIN eligibility from authorization

An invitation may optionally indicate that a staff membership is eligible to enroll a POS PIN. P0 must decide whether this is derived from the approved role/entitlement policy or persisted as a membership opt-in. Either way, eligibility is only permission to enroll a credential; it does not grant POS mode visibility or business operations.

### D7 — Do not silently enable offline POS

The current POS roadmap specifies online-only behavior. Preserve generic Sync guarantees and do not introduce offline PIN caching or offline cashier sessions without a separately approved, device-bound protocol and replay policy.

## Consequences

- Existing organization membership, invitation, role, auth, POS and Sync modules remain the source owners.
- New schema changes require composite tenant constraints, index review, migration-journal preflight and fresh/legacy fixture tests.
- A low-entropy PIN requires an appropriate KDF, protected server-side pepper, durable rate limiting and generic failure responses.
- Role/membership/PIN/terminal changes must take effect for active scoped sessions.
- App Mode access, product entitlement, business permissions and branch/register scope remain independent checks.

## Alternatives rejected

- **Separate cashier user/account:** duplicates global identity and breaks multi-organization membership.
- **Cashier as a membership type:** confuses a job responsibility with the existing owner/managed/portal relationship model.
- **PIN as global password:** incorrectly shares the credential across organizations and exposes a low-entropy secret to unrelated ERP sign-in.
- **POS-only frontend guard:** can be bypassed; session purpose must be enforced server-side.
- **Mode access as transaction permission:** contradicts the App Modes authorization model.
- **New register owned by Auth:** duplicates POS source-of-truth ownership.
- **Offline POS by assumption:** conflicts with current POS online-only release plan and is not proven by generic Sync support.

## Open decisions

See the initiative architecture's P0 decision register, including the PIN eligibility policy. This ADR must be updated to **Accepted** only after Khaled records the corresponding decisions in the repository's decision process. A recommendation in this document is not approval.
