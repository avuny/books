# Organization Staff Accounts & POS Cashier Authentication

This folder coordinates the cross-module delivery of staff onboarding and cashier authentication. It does **not** create a new server module or replace the owning modules.

## Read order

1. [Architecture and repository audit](../../architecture/ORGANIZATION-STAFF-AUTH.md) — current code evidence, source ownership, trust boundaries and open decisions.
2. [ADR 0002](../../adr/0002-organization-staff-pos-auth.md) — proposed identity/session boundaries; still awaiting owner approval.
3. [SPEC](./SPEC.md) — product behavior and acceptance criteria.
4. [IMPLEMENTATION-PLAN](./IMPLEMENTATION-PLAN.md) — phase graph, task IDs, issue mapping and gates.
5. [PROGRESS](./PROGRESS.md) — evidence-based status and first next action.
6. [TEST-PLAN](./TEST-PLAN.md) — acceptance criterion to named-test mapping.

## Delivery tracking

- Initiative tracker: [#703](https://github.com/avuny/books/issues/703)
- Documentation baseline: [#704](https://github.com/avuny/books/issues/704)
- Architecture / owner decisions: [#705](https://github.com/avuny/books/issues/705)
- Role-grant authorization: [#706](https://github.com/avuny/books/issues/706)
- Invitation username: [#707](https://github.com/avuny/books/issues/707)
- Membership PIN credentials: [#708](https://github.com/avuny/books/issues/708)
- Scoped sessions: [#709](https://github.com/avuny/books/issues/709)
- Trusted terminal binding: [#710](https://github.com/avuny/books/issues/710)
- POS PIN authentication: [#711](https://github.com/avuny/books/issues/711)
- Organization username/password login: [#712](https://github.com/avuny/books/issues/712)
- Staff management UX: [#713](https://github.com/avuny/books/issues/713)
- POS cashier unlock/switch UX: [#714](https://github.com/avuny/books/issues/714)
- Security and release hardening: [#715](https://github.com/avuny/books/issues/715)

All issues are intentionally unassigned. Khaled controls allocation and priority. Contributors must read the issue, linked docs, current code and fleet coordination rules before claiming work.

## Ownership boundaries

- Global identity/password: User + Auth modules.
- Membership and org username/status: Organization User module.
- Invitation lifecycle: Organization Invitation module.
- Role grants and permission resolution: Role + contracts permission registry.
- Terminal/register/shift and checkout: POS module.
- Capture/replay: Sync module.
- This initiative owns the cross-module requirements, integration plan and acceptance matrix.

Do not add a cashier membership type, duplicate user/member/invitation APIs, duplicate POS register or sale engine, or use App Mode visibility as authorization.
