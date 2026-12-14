# Test Plan — Organization Staff Accounts & POS Cashier Authentication

Standard: docs/TESTING-PLAN.md section 4 and the target module's AGENTS.md. Every SPEC acceptance criterion maps to one or more named tests below. Test names are proposed targets; they are **not evidence that tests currently exist or pass**. Record actual paths, commands and results in PROGRESS after implementation.

## Acceptance criteria to tests

| SPEC AC | Layer | Planned test file > test name | Status |
|---|---|---|---|
| AC-01 identity reuse | Invitation integration + DB | organization-invitation.service.spec.ts > acceptsExistingVerifiedUserWithoutCreatingIdentity; organization-invitation.routes.int.test.ts > linksExistingGlobalUserAcrossOrganizations | Planned |
| AC-02 membership username | DB + service | organization-user.service.spec.ts > allowsDifferentUsernamesAcrossOrganizations; repository integration > rejectsDuplicateUsernameWithinOrganization | Planned |
| AC-03 invitation username | Contract + service + route | organization-invitation.service.spec.ts > acceptsInvitationUsingSelectedUsernameAndEligibility, keepsInvitationRecoverableWhenUsernameConflicts, reactivatesWithSelectedUsername | Planned |
| AC-04 role safety | Role/Invitation unit + route integration | role.service.spec.ts > usesSharedRoleGrantPolicy, rejectsEscalationFromInvitation; invitation route integration > requiresRoleGrantAuthority | Planned |
| AC-05 POS role boundary | RBAC unit + POS integration | contracts RBAC > modeAccessDoesNotGrantPosSale; POS route integration > deniesSaleWithoutPosBusinessPermission | Planned |
| AC-06 global login compatibility | Auth service + route regression | auth.service.spec.ts > globalSignInRetainsMultiOrganizationSession; Auth routes > existing sign-in/refresh/sign-out regression | Planned |
| AC-07 organization login | Auth service + route integration | auth.service.spec.ts > signsInWithOrgUsernameAndGlobalPassword, cannotSwitchOrganizationFromScopedSession; host resolver > resolvesOrganizationBeforeUsernameLookup | Planned |
| AC-08 PIN lifecycle | Credential unit + DB integration | PIN service > enrollsMembershipScopedPinOnlyWhenEligible, eligibilityDoesNotGrantPosPermission, doesNotExposePinHash, resetRequiresFreshEnrollment, durablyLocksRepeatedFailures | Planned |
| AC-09 trusted terminal | POS/Auth integration | POS terminal tests > bindsTerminalToOneOrgRegister, revocationRejectsCashierUnlock; Auth > rejectsWrongTerminalOrganization | Planned |
| AC-10 POS-only session | Middleware + route integration | require-auth.middleware.spec.ts > posSessionAllowsOnlyPosRouteSet, posSessionCannotSwitchOrgOrAccessProfile, refreshPreservesPurpose | Planned |
| AC-11 server-derived cashier | POS service/route integration | pos-sale.routes.int.test.ts > usesCashierFromSessionNotRequestBody, recordsMembershipAttribution | Planned |
| AC-12 lifecycle revocation | Auth + membership integration | organization-user.service.spec.ts > deactivationRevokesScopedAccessOnlyForTargetOrg; Auth integration > rolePinAndTerminalRevocationAffectActiveSession | Planned |
| AC-13 safe switching | POS UI e2e | pos-cashier-switch.e2e.ts > locksPreviousCashierAndPreservesParkedCart, attributesNewOperationsToNewCashier | Planned |
| AC-14 Sync integrity | Sync/POS integration | sync.promotion.int.test.ts > revalidatesMemberAuthorizationOnReplay; POS e2e > switchingCashierDoesNotDeletePendingOutbox | Planned |
| AC-15 full verification | CI/release | Security regression, generated API, typecheck, lint, EN/AR and platform smoke checks | Planned |

## Detailed verification matrix

### Identity, membership and invitation

- Existing global user invited into a second and third organization remains one global user.
- The same user can have distinct org usernames, roles and PIN credential records in different orgs.
- Username collision is rejected inside one organization and allowed across organizations.
- Username normalization is consistent with existing contracts and DB constraint behavior.
- Acceptance handles new account, existing account, inactive membership, expired invite, revoked invite, role assignment failure and managed-user plan limit.
- The selected invitation username is not silently replaced with a generated fallback.
- Optional PIN eligibility is carried to membership state only under the approved policy and cannot substitute for a POS role/permission.

### Role grant and authorization

- Owner behavior matches current policy.
- Non-owner can add only roles whose allow statements they already possess under grantsAll.
- A caller with invitation-create but not role-grant authority cannot assign a powerful role.
- Invitation acceptance behavior is correct if inviter loses membership, role or grant authority between creation and acceptance.
- Explicit deny wins across multiple assigned roles.
- POS access:mode alone never permits sale, payment, register, shift or refund APIs.
- Role permission changes invalidate relevant cached member permissions.

### PIN security

- Correct PIN succeeds only for the selected eligible membership and org.
- A membership without PIN eligibility cannot enroll even if a client calls the endpoint directly; eligibility alone still cannot invoke POS operations.
- Wrong PIN and unknown username return indistinguishable public authentication errors.
- Repeated failures trigger durable throttling/lockout across Worker restarts and concurrent isolates.
- PIN reset/revoke immediately rejects prior PIN and existing cashier sessions.
- KDF/pepper values, raw PINs, access/refresh tokens and terminal secrets never appear in responses, logs, traces or activity metadata.
- Worker CPU/memory cost and concurrent-attack behavior are measured within deployment limits.

### Session and terminal isolation

- Global sessions retain existing login, refresh rotation, sign-out and sign-out-all behavior.
- Organization session rejects every other organization, even when the same global user belongs to it.
- POS session rejects profile, password reset, organization switcher, member administration, accounting and unrelated ERP APIs.
- Session scope cannot be changed by request header/body/client JWT claims.
- Terminal A cannot authenticate a cashier in Org B or Register B.
- Terminal revoke, org suspend, user suspend, membership deactivate, role removal and PIN reset affect subsequent requests.
- Refresh cannot broaden session purpose or organization context.
- Cross-org and wrong-member UUID substitution tests are mandatory.

### POS attribution and synchronization

- Cashier identity comes from the authenticated server session, not request JSON.
- Each completed source transaction and audit record has the correct member identity.
- Cashier switch ends/locks prior session before new session is activated.
- Carts and generic Sync pending outbox entries are not deleted on switch, lock or mode change.
- Current POS online-only policy is enforced; tests must not accidentally imply offline PIN unlock or offline tender.
- If a separate offline POS protocol is approved, add its own device credential, offline validity, revocation, replay and recovery tests before enabling it.

### Web, locales and accessibility

- Invitation form includes org username and role summary.
- Member list shows PIN status only, never a PIN or hash.
- Member self-enrollment/change, administrator reset and revoke follow permissions.
- EN/AR copy is complete; RTL layout and validation messages are inspected.
- Keyboard navigation, focus restoration, screen-reader labels, touch targets and responsive POS tablet layouts are verified.
- POS UI visual evidence follows the repository visual review rule: screenshots inspected in English/Arabic and required theme/viewport combinations.

## Regression suites to preserve

- apps/server/src/api/modules/organization-user/organization-user.service.spec.ts
- apps/server/src/api/modules/organization-invitation/organization-invitation.service.spec.ts
- apps/server/src/api/modules/role/role.service.spec.ts
- apps/server/src/api/modules/auth/ existing unit/route tests
- apps/server/src/api/modules/pos-sale/pos-sale.engine.spec.ts
- apps/server/src/api/modules/pos-sale/pos-sale.routes.int.test.ts
- apps/server/src/api/modules/sync/ existing promotion/replay tests

These are the current source owners' regression areas. The planned new named tests must be added within the appropriate owner module and adjusted to actual test conventions.

## Final checklist

- [ ] Unit/service tests for every policy and lifecycle transition.
- [ ] DB/migration tests for same-org FK, unique constraints, cleanup and rollback.
- [ ] Route integration: 401, 403, cross-org 404/denied, validation, abuse throttling and audit.
- [ ] Global auth regression and scoped session route matrix.
- [ ] Multi-membership identity, username, role and PIN independence.
- [ ] POS server-derived attribution and cashier-switch e2e.
- [ ] Sync replay and pending outbox preservation.
- [ ] Security review of low-entropy PIN, pepper, logs and lockout.
- [ ] EN/AR parity, RTL, a11y and supported visual/device checks.
- [ ] Generated clients, typecheck, lint and relevant CI green.
- [ ] Migration preflight, fresh and legacy fixture, rollback/recovery and tenant reconciliation.
- [ ] PROGRESS and issue statuses synchronized only after merged PR evidence.
